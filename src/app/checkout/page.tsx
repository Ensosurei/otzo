import { Checkout } from '@/components/ticketotzo/Checkout';
import { purchaseContinuation } from '@/lib/purchase-login';
import { requirePurchaseSession } from '@/lib/require-purchase-session';

export default async function CheckoutPage({ searchParams }: PageProps<'/checkout'>) {
  const search = await searchParams;
  await requirePurchaseSession(purchaseContinuation('/checkout', search));
  return <Checkout code={typeof search.orden === 'string' ? search.orden : undefined}
    eventId={typeof search.evento === 'string' ? search.evento : undefined} />;
}
