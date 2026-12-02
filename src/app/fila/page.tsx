import { redirect } from 'next/navigation';
import { VirtualQueue } from '@/components/ticketotzo/VirtualQueue';
import { purchaseContinuation } from '@/lib/purchase-login';
import { requirePurchaseSession } from '@/lib/require-purchase-session';

export default async function FilaPage({ searchParams }: PageProps<'/fila'>) {
  const search = await searchParams;
  const continuation = purchaseContinuation('/fila', search);
  await requirePurchaseSession(continuation);
  if (!continuation || typeof search.evento !== 'string') redirect('/');
  return <VirtualQueue key={search.evento} eventId={search.evento} />;
}
