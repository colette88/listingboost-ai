# ListingBoost Pro

ListingBoost Pro is Provision Studio’s workspace for physical and digital products. It connects the Listing Studio, Listing Audit, Keyword Studio, Platform Adapter, Marketing Studio, Product Positioning and Publication Readiness. The free demo uses two fictional products and consumes zero AI credits.

## Browser-only launch checklist

Use a separate Whop sandbox and a separate PostgreSQL database for Preview. Keep the existing production deployment until the preview purchase, restoration and refund checks pass. Do not reuse HostShield credentials, secrets or production data.

| Order | Where | Configuration and verification |
| --- | --- | --- |
| 1 | [Vercel project](https://vercel.com/colettesprojects/listingboost-ai) → Domains and Storage | Confirm the canonical production hostname. Connect eligible Neon PostgreSQL in the existing project. Use a dedicated database for each environment. Confirm the pooled URL is available as secret `DATABASE_URL` under the correct environment. The app creates its own schema on first authenticated use. |
| 2 | [Whop sandbox](https://sandbox.whop.com/dashboard/developer), then the [Whop business dashboard](https://whop.com/dashboard) | Create a ListingBoost Pro product and **USD 19.99 one-time plan** with continued access. Copy the hosted checkout URL, product ID `prod_…`, eligible plan ID `plan_…`, and selling account ID `biz_…`. These are non-secret. Confirm checkout shows a single charge. |
| 3 | [Whop Developer Dashboard](https://whop.com/dashboard/developer) → Apps → OAuth and Account API Keys | Select or create an app. Enable `openid` and add the exact callback `https://YOUR_HOST/api/access/callback` for the corresponding environment. Copy the non-secret `app_…` client ID. Create a secret Account API Key scoped to `payment:basic:read` for the selling account. The OAuth flow uses the documented PKCE exchange and bearer UserInfo. |
| 4 | Whop Developer → Webhooks | Create an account-scoped webhook at `https://YOUR_HOST/api/webhooks/whop`. Select `payment.succeeded`, `refund.created`, `refund.updated`, `dispute.created`, `dispute.updated`, `membership.activated` and `membership.updated` where offered. Select current native API version `2026-12-04-2` if available. Copy the secret signing value. Ensure Whop can reach the preview webhook. Confirm signed event delivery in the event log. |
| 5 | Vercel → Settings → Environment Variables | Set `APP_URL`, `WHOP_CHECKOUT_URL`, `WHOP_ACCOUNT_ID`, `WHOP_CLIENT_ID`, `WHOP_PRODUCT_IDS`, `WHOP_VARIANT_IDS`, secret `WHOP_API_KEY`, secret `WHOP_WEBHOOK_SECRET`, and a unique secret `SESSION_SECRET` with at least 32 random characters. Set `LISTINGBOOST_PRICE_CENTS=1999`, `AI_INCLUDED_CREDITS=20`, and optionally secret `OPENAI_API_KEY` with `OPENAI_MODEL=gpt-4o-mini`. Use `WHOP_SANDBOX=true` only for the isolated preview. After redeployment, compare the displayed price and link with Whop Checkout. |
| 6 | ListingBoost Preview and Whop sandbox | Verify a sandbox purchase, access from a fresh browser, denied access for other accounts, one validated AI generation, a full refund and access revocation. Verify dispute notifications where available. Confirm the same buyer cannot allocate the allowance twice. |
| 7 | GitHub pull request → existing Vercel project | After the sandbox verification and green checks, set matching live values in Production and merge. Confirm automatic deployment to the canonical host. Use a controlled production purchase and refund to verify activation and revocation before opening sales. |

Set comma-separated product and variant allowlists for legitimate future bundles. The database and session cookie are independent of other Provision Studio products.

## Workspace, policy and exports

- Profiles, keyword plans and drafts are stored in the signed-in browser profile. Back up and restore through Products. Approved versions stay available when edits create a new draft. The demo does not load or save paid workspace data.
- Listing Audit preserves the original text and lets sellers apply individual suggested changes. Readiness scores apply weights to confirmed checks and show Missing and Unknown separately. Channel guidance applies only to fields with a verified official source.
- [Etsy tags](https://help.etsy.com/hc/en-us/articles/360000336307-How-to-Use-Tags-to-Get-Found-in-Search), [Etsy title and listing fields](https://help.etsy.com/hc/en-us/articles/115015628707-How-to-Create-a-Listing), [Shopify search metadata](https://help.shopify.com/en/manual/promoting-marketing/seo/adding-keywords), and [eBay Trading API listing title](https://developer.ebay.com/Devzone/XML/docs/Reference/eBay/AddItem.html#Request.Item.Title) are recorded with their scopes in `lib/workspace.ts`. The app gives general editorial guidance for channels without verified field limits. It does not publish or look up live search metrics.
- Generic UTF-8 CSV exports use `Product, Platform, Document, Field, Value` rows. Each field is quoted and internal quotes are doubled. Formula-like values are escaped. CSV exports are for recordkeeping and editing. Check the marketplace’s own bulk-upload specification before converting an export.
- Support is available at hello.provisionstudio@gmail.com.

## Security and commercial design

Whop access uses an HttpOnly OAuth state cookie with PKCE and Whop UserInfo subjects. Independent PostgreSQL tables store hashed sessions, verified one-time purchases, signed webhook event identifiers and AI transactions. The server checks the selling account, user, product and variant. Full refunds and open or lost disputes are ineligible. Partial refunds preserve access. Signed events invalidate cached purchase checks. Whop remains authoritative for current payment state. Client trial counts and browser licenses are obsolete. The app removes only its two former storage keys.

There is one in-flight generation per account and a 12-attempt hourly limit. A validated response is committed with the credit decrement in one transaction. Results are encrypted for replay and are available for one hour. Interrupted and invalid outputs do not deduct credits. AI sends only submitted product facts and drafting context to OpenAI. Keep customer identifiers, payment data and marketplace credentials out of inputs. Deterministic tools use zero AI credits.

Whop integration references are the [OAuth guide](https://docs.whop.com/developer/guides/oauth), [current payments API](https://docs.whop.com/api-reference/payments/list-payments), [webhook guide](https://docs.whop.com/developer/guides/webhooks) and [sandbox guide](https://docs.whop.com/developer/guides/sandbox). HostShield PR #6 was used as the engineering reference.

## Allowance and costs

Pro defaults to 20 successful AI generations for an eligible purchaser. GPT-4o mini is configurable and has a 2,400 completion-token cap and a bounded input. At [published GPT-4o mini rates](https://openai.com/api/pricing/) of USD 0.15 per million input tokens and USD 0.60 per million output tokens, 4,000 input and 1,500 output tokens cost about USD 0.0015 per generation or USD 0.03 per full allowance. A budget case of 16,000 input and 2,400 output tokens costs about USD 0.077 for 20 successful attempts. Failed attempts can still incur provider charges. Twenty credits keep usage aligned with the other one-time Provision Studio products.

[Whop’s base domestic card rate](https://whop.com/pricing/) is 2.7% plus USD 0.30, or about USD 0.84 on USD 19.99. Method and geography affect fees. Eligible Neon free capacity and the existing commercial hosting can be used. Confirm [Vercel commercial plan terms](https://vercel.com/pricing) before launch.

## Verification

Use Node 22 or newer. Run `npm ci`, `npm run lint`, `npm run typecheck`, `npm test`, `npm run build`, and `npm run test:browser` after installing Playwright Chromium. For the integration suite, set `LISTINGBOOST_TEST_DB=1` and point `DATABASE_URL` at disposable PostgreSQL. Automated provider requests use fixtures. Paid-workspace browser tests use a fixture for access. Sandbox and live purchases require the corresponding Whop and Vercel configuration.
