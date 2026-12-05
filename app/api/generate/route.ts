import { NextRequest } from 'next/server';
import { createHmac } from 'node:crypto';
import {
  accessResponse,
  configuration,
  entitlement,
  sessionCookie,
  sessionUser,
} from '../../../lib/commerce';
import { aiInput, generate, readText, seal, unseal } from '../../../lib/server';
import { finish, reserve } from '../../../lib/store';
export const maxDuration = 60;
export async function POST(request: NextRequest) {
  if (!request.cookies.get(sessionCookie))
    return accessResponse({ error: 'Sign in with your purchasing Whop account.' }, 401);
  try {
    const config = configuration();
    if (request.headers.get('origin') !== config.origin)
      return accessResponse({ error: 'Invalid request origin.' }, 403);
    const user = await sessionUser(request.cookies.get(sessionCookie)?.value);
    if (!user) return accessResponse({ error: 'Sign in again to continue.' }, 401);
    const parsed = await readText(request, 22000)
      .then(JSON.parse)
      .then(aiInput.safeParse)
      .catch(() => null);
    if (!parsed?.success)
      return accessResponse(
        { error: 'Enter 12–12,000 characters and a language, then try again.' },
        400,
      );
    if (!process.env.OPENAI_API_KEY)
      return accessResponse(
        { error: 'AI is unavailable. Your deterministic tools remain available.' },
        503,
      );
    if (!(await entitlement(user)).active)
      return accessResponse({ error: 'An eligible ListingBoost purchase is required.' }, 403);
    const { requestId } = parsed.data;
    const digest = createHmac('sha256', config.secret).update(JSON.stringify(parsed.data)).digest('hex');
    const booked = await reserve(user, requestId, digest);
    if (booked.status === 'replay') return accessResponse({ fields: JSON.parse(unseal(booked.result)) });
    if (booked.status !== 'reserved') {
      const errors = {
        busy: [409, 'A generation is in progress. Retry the same request shortly.'],
        empty: [402, 'Your included AI allowance is used.'],
        denied: [403, 'Purchase verification expired. Please retry.'],
        limited: [429, 'Generation rate limit reached. Please wait before trying again.'],
        conflict: [409, 'Start a new generation after changing the input or after a failed attempt.'],
        expired: [
          410,
          'This result is no longer available. Check your saved drafts before starting again.',
        ],
      } as const;
      const [status, error] = errors[booked.status];
      return accessResponse({ error }, status);
    }
    let report: string;
    try {
      report = await generate(parsed.data);
    } catch {
      await finish(user, requestId, null);
      return accessResponse(
        { error: 'The AI draft could not be completed or validated. No credit was used.' },
        502,
      );
    }
    if (!(await finish(user, requestId, seal(report))))
      return accessResponse(
        { error: 'Generation could not be committed. Refresh your balance before trying again.' },
        409,
      );
    return accessResponse({ fields: JSON.parse(report) });
  } catch {
    return accessResponse(
      { error: 'Account or generation service unavailable. Retry the same request.' },
      503,
    );
  }
}
