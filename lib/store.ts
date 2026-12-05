import { createHash } from 'node:crypto';
import { Pool, type PoolClient } from 'pg';

const schema = `
  CREATE SCHEMA IF NOT EXISTS listingboost;
  CREATE TABLE IF NOT EXISTS listingboost.accounts (
    id text PRIMARY KEY, remaining integer NOT NULL CHECK (remaining >= 0),
    payment_id text UNIQUE, product_id text, variant_id text, invalidated_at timestamptz, checked_at timestamptz, active boolean NOT NULL DEFAULT false
  );
  CREATE TABLE IF NOT EXISTS listingboost.sessions (
    id text PRIMARY KEY, user_id text NOT NULL, expires_at timestamptz NOT NULL
  );
  CREATE INDEX IF NOT EXISTS lb_session_expiry ON listingboost.sessions (expires_at);
  CREATE TABLE IF NOT EXISTS listingboost.events (
    id text PRIMARY KEY, created_at timestamptz NOT NULL DEFAULT now()
  );
  CREATE TABLE IF NOT EXISTS listingboost.generations (
    user_id text NOT NULL REFERENCES listingboost.accounts(id), id uuid NOT NULL, digest text NOT NULL,
    state text NOT NULL CHECK (state IN ('running','done','failed')), created_at timestamptz NOT NULL DEFAULT now(),
    result text, completed_at timestamptz, PRIMARY KEY(user_id,id)
  );
  CREATE INDEX IF NOT EXISTS lb_generation_age ON listingboost.generations (created_at);
`;
let pool: Pool | undefined;
let initialised: Promise<void> | undefined;
export function hash(text: string) {
  return createHash('sha256').update(text).digest('hex');
}
export async function database() {
  if (!process.env.DATABASE_URL) throw Error('Account storage is unavailable.');
  pool ??= new Pool({
    connectionString: process.env.DATABASE_URL,
    max: 4,
    connectionTimeoutMillis: 4000,
    idleTimeoutMillis: 10000,
    query_timeout: 8000,
  });
  initialised ??= (async () => {
    const client = await pool!.connect();
    try {
      await client.query('BEGIN');
      await client.query('SELECT pg_advisory_xact_lock(491658201)');
      await client.query(schema);
      await client.query('COMMIT');
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
  })().catch((error: unknown) => {
    initialised = undefined;
    throw error;
  });
  await initialised;
  return pool;
}
export async function transaction<T>(run: (client: PoolClient) => Promise<T>): Promise<T> {
  const client = await (await database()).connect();
  try {
    await client.query('BEGIN');
    const result = await run(client);
    await client.query('COMMIT');
    return result;
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}
type Reservation =
  | { status: 'reserved' | 'busy' | 'empty' | 'denied' | 'limited' | 'conflict' | 'expired' }
  | { status: 'replay'; result: string };
export function reserve(user: string, id: string, digest: string): Promise<Reservation> {
  return transaction(async (db) => {
    const account = (
      await db.query(
        'SELECT remaining, active, checked_at, invalidated_at FROM listingboost.accounts WHERE id=$1 FOR UPDATE',
        [user],
      )
    ).rows[0];
    if (
      !account?.active ||
      !account.checked_at ||
      (account.invalidated_at && account.invalidated_at >= account.checked_at) ||
      Date.now() - new Date(account.checked_at).getTime() > 120000
    )
      return { status: 'denied' };
    await db.query(
      "UPDATE listingboost.generations SET state='failed' WHERE user_id=$1 AND state='running' AND created_at<now()-interval '2 minutes'",
      [user],
    );
    await db.query(
      "UPDATE listingboost.generations SET result=NULL WHERE user_id=$1 AND result IS NOT NULL AND completed_at<now()-interval '1 hour'",
      [user],
    );
    const existing = (
      await db.query(
        'SELECT digest,state,result FROM listingboost.generations WHERE user_id=$1 AND id=$2',
        [user, id],
      )
    ).rows[0];
    if (existing) {
      if (existing.digest !== digest) return { status: 'conflict' };
      if (existing.state === 'done')
        return existing.result ? { status: 'replay', result: existing.result } : { status: 'expired' };
      return { status: existing.state === 'running' ? 'busy' : 'conflict' };
    }
    if (account.remaining < 1) return { status: 'empty' };
    const activity = (
      await db.query(
        "SELECT count(*)::int count, bool_or(state='running') running FROM listingboost.generations WHERE user_id=$1 AND created_at>now()-interval '1 hour'",
        [user],
      )
    ).rows[0];
    if (activity.running) return { status: 'busy' };
    if (activity.count >= 12) return { status: 'limited' };
    await db.query(
      "INSERT INTO listingboost.generations(user_id,id,digest,state) VALUES($1,$2,$3,'running')",
      [user, id, digest],
    );
    return { status: 'reserved' };
  });
}
export function finish(user: string, id: string, result: string | null) {
  return transaction(async (db) => {
    const account = (
      await db.query(
        'SELECT remaining,active,checked_at,invalidated_at FROM listingboost.accounts WHERE id=$1 FOR UPDATE',
        [user],
      )
    ).rows[0];
    const canCharge =
      result !== null &&
      account?.active &&
      (!account.invalidated_at || account.checked_at > account.invalidated_at) &&
      account.remaining > 0;
    const updated = await db.query(
      "UPDATE listingboost.generations SET state=$3,result=$4,completed_at=now() WHERE user_id=$1 AND id=$2 AND state='running'",
      [user, id, canCharge ? 'done' : 'failed', canCharge ? result : null],
    );
    if (updated.rowCount && canCharge) {
      await db.query('UPDATE listingboost.accounts SET remaining=remaining-1 WHERE id=$1', [user]);
      return true;
    }
    return false;
  });
}
