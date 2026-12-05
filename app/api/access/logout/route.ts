import { NextRequest, NextResponse } from 'next/server';
import { accessResponse, configuration, sessionCookie } from '../../../../lib/commerce';
import { database, hash } from '../../../../lib/store';
export async function POST(request: NextRequest) {
  try {
    if (request.headers.get('origin') !== configuration().origin)
      return accessResponse({ error: 'Invalid origin.' }, 403);
    const session = request.cookies.get(sessionCookie)?.value;
    if (session)
      await (await database()).query('DELETE FROM listingboost.sessions WHERE id=$1', [hash(session)]);
    const response = NextResponse.redirect(new URL('/workspace', request.url), 303);
    response.cookies.delete(sessionCookie);
    response.headers.set('Cache-Control', 'no-store');
    return response;
  } catch {
    return accessResponse({ error: 'Could not sign out. Please retry.' }, 503);
  }
}
