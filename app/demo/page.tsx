import type { Metadata } from 'next';
import { Header, Footer } from '@/components/shell';
import { WorkspaceApp } from '@/components/workspace';
import { tools } from '@/lib/workspace';
import { offer } from '@/lib/offer';
export const metadata: Metadata = { title: 'Free interactive demo' };
export default async function Demo({ searchParams }: { searchParams: Promise<{ tool?: string }> }) {
  const requested = (await searchParams).tool;
  const initial = tools.find(([id]) => id === requested)?.[0];
  return (
    <>
      <Header />
      <WorkspaceApp demo initial={initial} pricing={offer()} />
      <Footer />
    </>
  );
}
