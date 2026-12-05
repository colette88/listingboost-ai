import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import { z } from 'zod';
import { database, hash } from './store';

export const userId = z.string().regex(/^user_[A-Za-z0-9]{1,100}$/);
const productId = z.string().regex(/^prod_[A-Za-z0-9]{1,100}$/);
const variantId = z.string().regex(/^plan_[A-Za-z0-9]{1,100}$/);
export function allowance() {
  return z.coerce
    .number()
    .int()
    .min(0)
    .max(100)
    .parse(process.env.AI_INCLUDED_CREDITS ?? 20);
}
export function configuration() {
  const account = z
    .string()
    .regex(/^biz_[A-Za-z0-9]{1,100}$/)
    .parse(process.env.WHOP_ACCOUNT_ID);
  const app = z
    .string()
    .regex(/^app_[A-Za-z0-9]{1,100}$/)
    .parse(process.env.WHOP_CLIENT_ID);
  const products = z
    .array(productId)
    .nonempty()
    .max(12)
    .parse(process.env.WHOP_PRODUCT_IDS?.split(',').map((s) => s.trim()));
  const variants = z
    .array(variantId)
    .nonempty()
    .max(24)
    .parse(process.env.WHOP_VARIANT_IDS?.split(',').map((s) => s.trim()));
  const key = z.string().min(16).parse(process.env.WHOP_API_KEY);
  const origin = new URL(z.string().url().parse(process.env.APP_URL));
  const secret = z.string().min(32).parse(process.env.SESSION_SECRET);
  if (origin.protocol !== 'https:' && origin.hostname !== 'localhost' && origin.hostname !== '127.0.0.1')
    throw Error('HTTPS is required.');
  const host =
    process.env.WHOP_SANDBOX === 'true' ? 'https://sandbox-api.whop.com' : 'https://api.whop.com';
  return { account, app, products, variants, key, origin: origin.origin, secret, host };
}
export const accessResponse = (body: unknown, status = 200) =>
  Response.json(body, { status, headers: { 'Cache-Control': 'no-store' } });
export const token = () => randomBytes(32).toString('base64url');
const secure = () => process.env.NODE_ENV === 'production';
export const cookieOptions = () => ({
  httpOnly: true,
  sameSite: 'lax' as const,
  secure: secure(),
  path: '/',
});
export const sessionCookie = 'lb_session';
export function oauthSignature(value: string) {
  return createHmac('sha256', configuration().secret).update(value).digest('base64url');
}
export function equals(a: string, b: string) {
  const left = Buffer.from(a),
    right = Buffer.from(b);
  return left.length === right.length && timingSafeEqual(left, right);
}
export async function createSession(user: string) {
  const value = token();
  const db = await database();
  await db.query('DELETE FROM listingboost.sessions WHERE expires_at<now()');
  await db.query(
    "INSERT INTO listingboost.sessions(id,user_id,expires_at) VALUES ($1,$2,now()+interval '30 days')",
    [hash(value), user],
  );
  return value;
}
export async function sessionUser(value?: string) {
  if (!value || !/^[-\w]{43}$/.test(value)) return null;
  const db = await database();
  const result = await db.query(
    'SELECT user_id FROM listingboost.sessions WHERE id=$1 AND expires_at>now()',
    [hash(value)],
  );
  return userId.safeParse(result.rows[0]?.user_id).data ?? null;
}

const payments = z.object({
  data: z.array(
    z.object({
      id: z.string(),
      status: z.string(),
      substatus: z.string(),
      account_id: z.string().nullable(),
      product_id: z.string().nullable(),
      variant_id: z.string().nullable(),
      billing_reason: z.string().nullable(),
      user: z.object({ id: z.string() }).nullable(),
    }),
  ),
  page_info: z.object({ has_next_page: z.boolean(), end_cursor: z.string().nullable() }),
});
const accepted = new Set([
  'succeeded',
  'partially_refunded',
  'dispute_won',
  'dispute_warning_closed',
  'resolution_won',
]);
async function getPurchase(user: string, config: ReturnType<typeof configuration>) {
  const url = new URL('/api/v1/payments', config.host);
  url.search = new URLSearchParams({
    mode: 'account_sales',
    account_id: config.account,
    user_id: user,
    first: '50',
    status: 'paid',
  }).toString();
  for (let page = 0; page < 10; page++) {
    const result = await fetch(url, {
      headers: { Authorization: 'Bearer ' + config.key, 'Api-Version-Date': '2026-12-04-2' },
      cache: 'no-store',
      signal: AbortSignal.timeout(4500),
      redirect: 'error',
    });
    if (!result.ok) throw Error('Whop could not verify access. Please retry.');
    const parsed = payments.parse(await result.json());
    const match = parsed.data.find(
      (p) =>
        p.account_id === config.account &&
        p.user?.id === user &&
        p.product_id &&
        config.products.includes(p.product_id) &&
        p.variant_id &&
        config.variants.includes(p.variant_id) &&
        p.billing_reason === 'one_time' &&
        p.status === 'paid' &&
        accepted.has(p.substatus),
    );
    if (match) return match;
    if (!parsed.page_info.has_next_page) return null;
    if (!parsed.page_info.end_cursor || parsed.page_info.end_cursor === url.searchParams.get('after'))
      break;
    url.searchParams.set('after', parsed.page_info.end_cursor);
  }
  throw Error('Whop could not complete the purchase check.');
}
export async function entitlement(user: string) {
  const config = configuration();
  const db = await database();
  const previous = (await db.query('SELECT * FROM listingboost.accounts WHERE id=$1', [user])).rows[0];
  if (
    previous?.checked_at &&
    (!previous.invalidated_at || previous.checked_at > previous.invalidated_at) &&
    Date.now() - new Date(previous.checked_at).getTime() < 30000 &&
    (!previous.active ||
      (config.products.includes(previous.product_id) && config.variants.includes(previous.variant_id)))
  ) {
    return { active: Boolean(previous.active), remaining: Number(previous.remaining) };
  }
  const observedAt = new Date();
  const purchase = await getPurchase(user, config);
  if (!purchase) {
    await db.query(
      `INSERT INTO listingboost.accounts(id,remaining,checked_at,active) VALUES($1,0,$2,false)
      ON CONFLICT(id) DO UPDATE SET active=false,checked_at=$2
      WHERE (listingboost.accounts.checked_at IS NULL OR listingboost.accounts.checked_at<=$2)
      AND (listingboost.accounts.invalidated_at IS NULL OR listingboost.accounts.invalidated_at<$2)`,
      [user, observedAt],
    );
    return { active: false, remaining: 0 };
  }
  const saved = await db.query(
    `INSERT INTO listingboost.accounts(id,remaining,payment_id,product_id,variant_id,checked_at,active)
    VALUES($1,$2,$3,$4,$5,$6,true) ON CONFLICT(id) DO UPDATE SET remaining=CASE WHEN listingboost.accounts.payment_id IS NULL THEN $2 ELSE listingboost.accounts.remaining END, payment_id=$3,product_id=$4,variant_id=$5,checked_at=$6,active=true
    WHERE (listingboost.accounts.checked_at IS NULL OR listingboost.accounts.checked_at<=$6)
      AND (listingboost.accounts.invalidated_at IS NULL OR listingboost.accounts.invalidated_at<$6) RETURNING remaining`,
    [user, allowance(), purchase.id, purchase.product_id, purchase.variant_id, observedAt],
  );
  if (!saved.rowCount) {
    const current = (
      await db.query(
        'SELECT active,remaining,checked_at,invalidated_at FROM listingboost.accounts WHERE id=$1',
        [user],
      )
    ).rows[0];
    return {
      active: Boolean(
        current?.active && (!current.invalidated_at || current.checked_at > current.invalidated_at),
      ),
      remaining: Number(current?.remaining ?? 0),
    };
  }
  return { active: true, remaining: Number(saved.rows[0].remaining) };
}
