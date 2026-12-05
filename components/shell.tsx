import Link from 'next/link';
import { Zap } from 'lucide-react';
export const support = 'hello.provisionstudio@gmail.com';
export function Header() {
  return (
    <header className="site-head">
      <Link href="/" className="brand">
        <span className="brand-icon">
          <Zap size={19} />
        </span>
        ListingBoost <span className="brand-pro">PRO</span>
      </Link>
      <nav aria-label="Main navigation">
        <Link href="/demo">Demo</Link>
        <Link href="/workspace">Workspace</Link>
        <Link href="/privacy">Privacy</Link>
      </nav>
    </header>
  );
}
export function Footer() {
  return (
    <footer className="site-foot">
      <strong>Provision Studio</strong>
      <Link href="/privacy">Privacy and terms</Link>
      <a href={'mailto:' + support}>{support}</a>
    </footer>
  );
}
