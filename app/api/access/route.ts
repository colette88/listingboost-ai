import { NextRequest } from 'next/server';
import { accessResponse, entitlement, sessionCookie, sessionUser } from '../../../lib/commerce';
export async function GET(request: NextRequest) {
  try {
    const user = await sessionUser(request.cookies.get(sessionCookie)?.value);
    if (!user) return accessResponse({ signedIn: false, active: false, remaining: 0 });
    return accessResponse({
      signedIn: true,
      workspaceId: user,
      ...(await entitlement(user)),
      aiEnabled: Boolean(process.env.OPENAI_API_KEY),
    });
  } catch {
    return accessResponse(
      { error: 'Account verification is temporarily unavailable. Please retry.' },
      503,
    );
  }
}
