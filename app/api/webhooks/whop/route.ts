import { createHmac } from 'node:crypto';
import { z } from 'zod';
import { accessResponse, equals } from '../../../../lib/commerce';
import { transaction } from '../../../../lib/store';
import { readText } from '../../../../lib/server';
const types = [
  'payment.succeeded',
  'refund.created',
  'refund.updated',
  'dispute.created',
  'dispute.updated',
  'membership.activated',
  'membership.updated',
];
const envelope = z.object({
  id: z.string().max(120),
  type: z.string(),
  account_id: z.string().optional(),
  company_id: z.string().optional(),
  data: z.record(z.string(), z.unknown()),
});
export function validWebhook(headers: Headers, raw: string, secret: string, now = Date.now()) {
  const id = headers.get('webhook-id');
  const timestamp = headers.get('webhook-timestamp');
  if (
    !id ||
    id.length > 120 ||
    !timestamp ||
    !/^\d{10}$/.test(timestamp) ||
    Math.abs(now / 1000 - Number(timestamp)) > 300
  )
    return false;
  const expected = createHmac('sha256', secret)
    .update(id + '.' + timestamp + '.' + raw)
    .digest('base64');
  return (headers.get('webhook-signature') ?? '')
    .split(/\s+/)
    .some((value) => value.startsWith('v1,') && equals(value.slice(3), expected));
}
export async function POST(request: Request) {
  const secret = process.env.WHOP_WEBHOOK_SECRET;
  if (!secret || !process.env.WHOP_ACCOUNT_ID)
    return accessResponse({ error: 'Webhook unavailable.' }, 503);
  try {
    const raw = await readText(request, 128000);
    if (!validWebhook(request.headers, raw, secret))
      return accessResponse({ error: 'Invalid signature.' }, 401);
    const event = envelope.parse(JSON.parse(raw));
    if (event.id !== request.headers.get('webhook-id'))
      return accessResponse({ error: 'Invalid event identity.' }, 400);
    const account = event.account_id ?? event.company_id ?? event.data.account_id;
    if (account !== process.env.WHOP_ACCOUNT_ID || !types.includes(event.type))
      return accessResponse({ received: true });
    await transaction(async (db) => {
      const inserted = await db.query(
        'INSERT INTO listingboost.events(id) VALUES($1) ON CONFLICT DO NOTHING',
        [event.id],
      );
      if (!inserted.rowCount) return;
      const payment = event.data.payment;
      const paymentId =
        event.data.payment_id ??
        (typeof payment === 'object' && payment !== null && 'id' in payment ? payment.id : undefined) ??
        (event.type === 'payment.succeeded' ? event.data.id : undefined);
      if (typeof paymentId === 'string') {
        await db.query('UPDATE listingboost.accounts SET invalidated_at=now() WHERE payment_id=$1', [
          paymentId,
        ]);
      } else {
        const member = z.object({ user_id: z.string() }).safeParse(event.data);
        if (member.success)
          await db.query('UPDATE listingboost.accounts SET invalidated_at=now() WHERE id=$1', [
            member.data.user_id,
          ]);
      }
    });
    return accessResponse({ received: true });
  } catch (error) {
    if (error instanceof SyntaxError || error instanceof z.ZodError || error instanceof RangeError)
      return accessResponse({ error: 'Invalid event.' }, 400);
    return accessResponse({ error: 'Webhook temporarily unavailable.' }, 503);
  }
}
