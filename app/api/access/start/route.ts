import { createHash } from 'node:crypto';
import { NextResponse } from 'next/server';
import { configuration, cookieOptions, oauthSignature, token } from '../../../../lib/commerce';
export function GET(request: Request) {
  try {
    const config = configuration();
    if (!process.env.DATABASE_URL) throw Error();
    const state = token(),
      verifier = token();
    const payload = [state, verifier, Date.now() + 600000].join('.');
    const url = new URL('/oauth/authorize', config.host);
    url.search = new URLSearchParams({
      response_type: 'code',
      client_id: config.app,
      redirect_uri: config.origin + '/api/access/callback',
      scope: 'openid',
      state,
      nonce: token(),
      code_challenge: createHash('sha256').update(verifier).digest('base64url'),
      code_challenge_method: 'S256',
    }).toString();
    const response = NextResponse.redirect(url);
    response.headers.set('Cache-Control', 'no-store');
    response.cookies.set('lb_oauth', payload + '.' + oauthSignature(payload), {
      ...cookieOptions(),
      maxAge: 600,
    });
    return response;
  } catch {
    return NextResponse.redirect(new URL('/workspace?access=unavailable', request.url));
  }
}
