import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import {
  configuration,
  cookieOptions,
  createSession,
  equals,
  oauthSignature,
  sessionCookie,
  userId,
} from '../../../../lib/commerce';
export async function GET(request: NextRequest) {
  let response: NextResponse;
  try {
    const config = configuration();
    const [state, verifier, expires, signature, extra] =
      request.cookies.get('lb_oauth')?.value.split('.') ?? [];
    const url = request.nextUrl;
    const code = url.searchParams.get('code');
    if (
      extra ||
      !state ||
      !verifier ||
      !signature ||
      Number(expires) < Date.now() ||
      !equals(state, url.searchParams.get('state') ?? '') ||
      !equals(signature, oauthSignature([state, verifier, expires].join('.'))) ||
      !code ||
      code.length > 8192
    )
      throw Error();
    const exchange = await fetch(config.host + '/oauth/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        grant_type: 'authorization_code',
        code,
        client_id: config.app,
        code_verifier: verifier,
        redirect_uri: config.origin + '/api/access/callback',
      }),
      signal: AbortSignal.timeout(7000),
      redirect: 'error',
    });
    if (!exchange.ok) throw Error();
    const { access_token } = z.object({ access_token: z.string().min(1) }).parse(await exchange.json());
    const identity = await fetch(config.host + '/oauth/userinfo', {
      headers: { Authorization: 'Bearer ' + access_token },
      cache: 'no-store',
      signal: AbortSignal.timeout(5000),
      redirect: 'error',
    });
    if (!identity.ok) throw Error();
    const { sub } = z.object({ sub: userId }).parse(await identity.json());
    const session = await createSession(sub);
    response = NextResponse.redirect(new URL('/workspace', config.origin));
    response.cookies.set(sessionCookie, session, { ...cookieOptions(), maxAge: 2592000 });
  } catch {
    response = NextResponse.redirect(new URL('/workspace?access=failed', request.url));
  }
  response.cookies.delete('lb_oauth');
  response.headers.set('Cache-Control', 'no-store');
  response.headers.set('Referrer-Policy', 'no-referrer');
  return response;
}
