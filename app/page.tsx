import Link from 'next/link';
import {
  ArrowRight,
  FilePenLine,
  ScanText,
  Search,
  Layers,
  Megaphone,
  Target,
  ListChecks,
} from 'lucide-react';
import { Header, Footer } from '@/components/shell';
import { tools } from '@/lib/workspace';
import { offer } from '@/lib/offer';

export const dynamic = 'force-dynamic';
export default function Home() {
  const pricing = offer();
  const icons = [FilePenLine, ScanText, Search, Layers, Megaphone, Target, ListChecks];
  return (
    <>
      <Header />
      <main className="container">
        <section className="hero">
          <div>
            <p className="eyebrow">The product listing workspace</p>
            <h1>
              Better listings.
              <br />
              <em>Stronger positioning.</em>
              <br />
              Smarter selling.
            </h1>
            <p className="lede">
              Create, assess and adapt product listings and campaign copy from the same verified facts.
              Built for independent sellers of physical and digital products.
            </p>
            <div className="actions">
              <Link href="/demo" className="button primary">
                Try the free demo <ArrowRight size={17} />
              </Link>
              <a className="button" href="#purchase">
                See pricing
              </a>
            </div>
          </div>
          <aside className="hero-card" aria-label="Example workflow">
            <p className="eyebrow">From product facts to launch</p>
            <h2>Linen weekly planner</h2>
            <div>
              <strong>Positioning</strong>
              <p>Undated weekly planning with a reusable layout.</p>
            </div>
            <div>
              <strong>Listing audit</strong>
              <p>Replace unsupported performance promises with verified features.</p>
            </div>
            <div>
              <strong>Channel versions</strong>
              <p>Prepare Etsy tags, Amazon bullets and Shopify search metadata.</p>
            </div>
            <Link href="/demo?tool=adapter">
              Compare the sample versions <ArrowRight size={17} />
            </Link>
          </aside>
        </section>
        <section className="block">
          <h2>Seven tools, one source of product facts</h2>
          <p>
            Reuse approved wording across Etsy, Amazon, Shopify, eBay, WooCommerce and independent
            stores.
          </p>
          <div className="card-grid">
            {tools.map(([id, title, details], i) => {
              const Icon = icons[i];
              return (
                <Link className="card" href={'/demo?tool=' + id} key={id}>
                  <Icon size={21} />
                  <strong>{title}</strong>
                  <span>{details}</span>
                </Link>
              );
            })}
          </div>
        </section>
        <section className="price-box" id="purchase">
          <div>
            <h2>ListingBoost Pro</h2>
            <p>
              Save multiple product profiles, approve and version listings, and export campaign copy and
              reports. Workspace data stays in your browser.
            </p>
          </div>
          <div>
            <strong>{pricing.display}</strong>
            <p>USD one-time purchase through Whop</p>
            <p>
              {pricing.credits} included AI generations when enabled. Standard tools use zero credits.
            </p>
            <div className="actions">
              {pricing.checkout ? (
                <a className="button primary" href={pricing.checkout}>
                  Buy through Whop
                </a>
              ) : (
                <span>Checkout is currently unavailable.</span>
              )}
              <Link className="button" href="/workspace">
                Restore purchase
              </Link>
            </div>
          </div>
        </section>
      </main>
      <Footer />
    </>
  );
}
