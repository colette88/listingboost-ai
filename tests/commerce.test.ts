import test from 'node:test';
import assert from 'node:assert/strict';
import { createHmac, randomUUID } from 'node:crypto';
import { NextRequest } from 'next/server';
import { GET as start } from '../app/api/access/start/route';
import { GET as callback } from '../app/api/access/callback/route';
import { GET as access } from '../app/api/access/route';
import { POST as ai } from '../app/api/generate/route';
import { POST as webhook, validWebhook } from '../app/api/webhooks/whop/route';
import { database, finish, reserve } from '../lib/store';

const secret = 'ws_local_whop_webhook_fixture_only';
const origin = 'http://localhost:3000';
const headers = (
  body: string,
  timestamp = String(Math.floor(Date.now() / 1000)),
  id = 'msg_fixture',
) => {
  const signature = createHmac('sha256', secret)
    .update(id + '.' + timestamp + '.' + body)
    .digest('base64');
  return new Headers({
    'webhook-id': id,
    'webhook-timestamp': timestamp,
    'webhook-signature': 'v1,' + signature,
  });
};
test('webhook verifies the original bytes and rejects aged events', () => {
  const raw = '{"example":1}';
  assert.ok(validWebhook(headers(raw), raw, secret));
  assert.equal(validWebhook(headers(raw), raw + ' ', secret), false);
  assert.equal(validWebhook(headers(raw, '1234567890'), raw, secret), false);
});
test('AI route rejects an anonymous caller before provider access', async () => {
  const result = await ai(new NextRequest(origin + '/api/generate', { method: 'POST' }));
  assert.equal(result.status, 401);
  assert.equal(result.headers.get('cache-control'), 'no-store');
});
test(
  'OAuth, payment revocation, replay and concurrency with PostgreSQL',
  { skip: process.env.LISTINGBOOST_TEST_DB !== '1' },
  async (t) => {
    Object.assign(process.env, {
      APP_URL: origin,
      WHOP_ACCOUNT_ID: 'biz_fixture',
      WHOP_CLIENT_ID: 'app_fixture',
      WHOP_PRODUCT_IDS: 'prod_fixture',
      WHOP_VARIANT_IDS: 'plan_fixture',
      WHOP_API_KEY: 'local-only-key-fixture',
      WHOP_WEBHOOK_SECRET: secret,
      AI_INCLUDED_CREDITS: '2',
      SESSION_SECRET: 'a long local fixture value for session security',
      OPENAI_API_KEY: 'fixture',
    });
    const db = await database();
    const suffix = randomUUID().replaceAll('-', '');
    const user = 'user_' + suffix;
    const payment = 'pay_' + suffix;
    const event = 'msg_' + suffix;
    let substatus = 'succeeded',
      product = 'prod_fixture',
      validAI = true;
    const mock = t.mock.method(
      globalThis,
      'fetch',
      async (address: URL | string, init?: RequestInit) => {
        const url = new URL(String(address));
        if (url.pathname === '/oauth/token') {
          const data = JSON.parse(String(init?.body));
          assert.equal(data.code, 'local-fixture');
          assert.equal(data.code_verifier.length, 43);
          return Response.json({ access_token: 'fixture-token' });
        }
        if (url.pathname === '/oauth/userinfo') {
          assert.equal(new Headers(init?.headers).get('authorization'), 'Bearer fixture-token');
          return Response.json({ sub: user });
        }
        if (url.pathname === '/api/v1/payments') {
          assert.equal(url.searchParams.get('user_id'), user);
          assert.equal(url.searchParams.get('account_id'), 'biz_fixture');
          return Response.json({
            data: [
              {
                id: payment,
                account_id: 'biz_fixture',
                product_id: product,
                variant_id: 'plan_fixture',
                user: { id: user },
                billing_reason: 'one_time',
                status: 'paid',
                substatus,
              },
            ],
            page_info: { has_next_page: false, end_cursor: null },
          });
        }
        if (url.hostname === 'api.openai.com')
          return Response.json({
            choices: [
              {
                finish_reason: 'stop',
                message: {
                  content: JSON.stringify(
                    validAI
                      ? { fields: [{ name: 'Caption', value: 'Fact-based draft' }] }
                      : { invalid: true },
                  ),
                },
              },
            ],
          });
        throw Error('Unexpected network request.');
      },
    );
    try {
      const auth = start(new Request(origin + '/api/access/start'));
      const state = new URL(auth.headers.get('location')!).searchParams.get('state');
      assert.ok(state);
      const authCookie = auth.headers.get('set-cookie')!.split(';')[0];
      const bad = await callback(
        new NextRequest(origin + '/api/access/callback?code=local-fixture&state=wrong', {
          headers: { cookie: authCookie },
        }),
      );
      assert.match(bad.headers.get('location')!, /access=failed/);
      assert.equal(mock.mock.callCount(), 0);
      const good = await callback(
        new NextRequest(origin + '/api/access/callback?code=local-fixture&state=' + state, {
          headers: { cookie: authCookie },
        }),
      );
      const match = good.headers.get('set-cookie')!.match(/lb_session=[^;]+/);
      assert.ok(match);
      const check = () =>
        access(new NextRequest(origin + '/api/access', { headers: { cookie: match[0] } })).then(
          (response) => response.json(),
        );
      product = 'prod_other';
      assert.equal((await check()).active, false);
      product = 'prod_fixture';
      await db.query('UPDATE listingboost.accounts SET checked_at=NULL WHERE id=$1', [user]);
      assert.deepEqual(await check(), {
        signedIn: true,
        workspaceId: user,
        active: true,
        remaining: 2,
        aiEnabled: true,
      });

      const data = {
        requestId: randomUUID(),
        kind: 'marketing',
        text: 'These are factual local notes.',
        context: 'Test report',
        language: 'English',
        platform: 'Etsy',
      };
      const request = (payload: typeof data, requestOrigin = origin) =>
        ai(
          new NextRequest(origin + '/api/generate', {
            method: 'POST',
            headers: { cookie: match[0], origin: requestOrigin, 'Content-Type': 'application/json' },
            body: JSON.stringify(payload),
          }),
        );
      assert.equal((await request(data, 'https://other.example')).status, 403);
      validAI = false;
      assert.equal((await request(data)).status, 502);
      assert.equal((await check()).remaining, 2);
      validAI = true;
      const success = { ...data, requestId: randomUUID() };
      const first = await request(success);
      assert.equal(first.status, 200);
      assert.equal((await request(success)).status, 200);
      assert.equal((await check()).remaining, 1);
      const parallel = await Promise.all(
        [randomUUID(), randomUUID()].map(async (id) => ({ id, ...(await reserve(user, id, id)) })),
      );
      assert.equal(parallel.filter((item) => item.status === 'reserved').length, 1);
      const reserved = parallel.find((item) => item.status === 'reserved')!;
      assert.equal(await finish(user, reserved.id, 'opaque fixture'), true);
      assert.equal(await finish(user, reserved.id, 'opaque fixture'), false);
      assert.equal((await check()).remaining, 0);

      const raw = JSON.stringify({
        id: event,
        type: 'refund.updated',
        account_id: 'biz_fixture',
        data: { payment_id: payment },
      });
      const deliver = () =>
        webhook(
          new Request(origin + '/api/webhooks/whop', {
            method: 'POST',
            headers: headers(raw, undefined, event),
            body: raw,
          }),
        );
      substatus = 'refunded';
      assert.equal((await deliver()).status, 200);
      assert.equal((await deliver()).status, 200);
      assert.equal(
        (await db.query('SELECT count(*)::int n FROM listingboost.events WHERE id=$1', [event])).rows[0]
          .n,
        1,
      );
      assert.equal((await check()).active, false);
      substatus = 'dispute_won';
      await db.query('UPDATE listingboost.accounts SET checked_at=NULL WHERE id=$1', [user]);
      assert.equal((await check()).active, true);
      assert.equal((await check()).remaining, 0);
    } finally {
      await db.query('DELETE FROM listingboost.generations WHERE user_id=$1', [user]);
      await db.query('DELETE FROM listingboost.sessions WHERE user_id=$1', [user]);
      await db.query('DELETE FROM listingboost.accounts WHERE id=$1', [user]);
      await db.query('DELETE FROM listingboost.events WHERE id=$1', [event]);
      await db.end();
    }
  },
);
