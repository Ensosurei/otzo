import TicketAdminPage from '@/components/ticketotzo/TicketAdminPage';

export default async function AdminEventOrdersPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <TicketAdminPage key={id} section="orders" eventId={id} />;
}
