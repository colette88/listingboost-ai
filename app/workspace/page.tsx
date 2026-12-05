import type { Metadata } from 'next';
import { Header, Footer } from '@/components/shell';
import { WorkspaceApp } from '@/components/workspace';
import { offer } from '@/lib/offer';
export const metadata: Metadata = { title: 'Seller workspace', robots: { index: false, follow: false } };
export default async function Workspace({
  searchParams,
}: {
  searchParams: Promise<{ access?: string }>;
}) {
  return (
    <>
      <Header />
      <WorkspaceApp accessError={(await searchParams).access} pricing={offer()} />
      <Footer />
    </>
  );
}
