import TicketAdminPage from '@/components/ticketotzo/TicketAdminPage';

export default async function AdminInventoryPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <TicketAdminPage key={id} section="inventory" eventId={id} />;
}
