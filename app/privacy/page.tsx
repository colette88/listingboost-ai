import type { Metadata } from 'next';
import { Header, Footer, support } from '@/components/shell';
export const metadata: Metadata = { title: 'Privacy and product terms' };
export default function Privacy() {
  return (
    <>
      <Header />
      <main className="container prose block">
        <h1>Privacy and product terms</h1>
        <h2>Where your workspace lives</h2>
        <p>
          Product profiles, keyword plans and saved drafts are stored in this browser. They do not sync
          across devices. People who share this browser profile may be able to access its data. Export a
          backup before clearing browser data. Delete your workspace from Products or clear this site’s
          browser data.
        </p>
        <h2>Payments and access</h2>
        <p>
          Whop handles checkout and sign-in. ListingBoost stores a Whop user identifier, verified
          purchase reference, hashed session tokens and AI usage records to restore access and prevent
          duplicate spending.
        </p>
        <h2>Optional AI assistance</h2>
        <p>
          When you request an AI draft, the displayed inputs and drafting context are sent to OpenAI.
          Omit payment data, marketplace credentials, customer identifiers and confidential information.
          Encrypted results are replayable for one hour. Usage identifiers are retained to prevent
          repeated charging.
        </p>
        <h2>Publication and service terms</h2>
        <p>
          Review facts, claims, translations, category rules and marketplace requirements before
          publishing. Readiness is an internal preparation measure. The tools do not predict rankings,
          sales or conversion, and they do not publish to marketplaces. The one-time purchase provides
          access while the service is available and the purchase remains eligible. AI use is limited to
          the included allowance.
        </p>
        <p>
          <a href={'mailto:' + support}>{support}</a>
        </p>
      </main>
      <Footer />
    </>
  );
}
