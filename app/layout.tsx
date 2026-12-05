import type { Metadata } from 'next';
import './globals.css';
const description =
  'Create, assess, adapt and improve product listings and marketing content for Etsy, Amazon, Shopify, eBay and independent stores.';
export const metadata: Metadata = {
  title: {
    default: 'ListingBoost Pro | Product listings and seller marketing',
    template: '%s | ListingBoost Pro',
  },
  description,
  openGraph: { title: 'ListingBoost Pro', description, type: 'website' },
  twitter: { card: 'summary', title: 'ListingBoost Pro', description },
};
export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
