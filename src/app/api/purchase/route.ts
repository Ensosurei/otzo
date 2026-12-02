import { getSessionAccount } from '@/lib/auth-session';
import { completeOrder, listOrders, readOrder, reserveSeats } from '@/lib/ticket-purchase';

const headers = { 'Cache-Control': 'no-store' };
const codePattern = /^OT-[a-f0-9-]{36}$/i;
const uuidPattern = /^[a-f0-9-]{36}$/i;
const signIn = () => Response.json({ error: 'Inicia sesión para continuar.' }, { status: 401, headers });
const offline = () => Response.json({ error: 'No pudimos confirmar la operación. Puedes volver a intentarlo en unos segundos.' }, { status: 503, headers });

export async function GET(request: Request) {
  try {
    const user = await getSessionAccount();
    if (!user) return signIn();
    const code = new URL(request.url).searchParams.get('orden');
    if (code === null) return Response.json(await listOrders(String(user.id)), { headers });
    const order = codePattern.test(code) ? await readOrder(String(user.id), code) : null;
    return order ? Response.json(order, { headers }) : Response.json({ error: 'No encontramos esa orden.' }, { status: 404, headers });
  } catch (error) {
    console.error('No se pudo consultar la orden', (error as { code?: string }).code ?? 'SERVICIO');
    return offline();
  }
}

export async function POST(request: Request) {
  try {
    const user = await getSessionAccount();
    if (!user) return signIn();
    const data = await request.json().catch(() => null);
    if (data?.action === 'reserve' && typeof data.eventId === 'string' && /^otzo-demo-concierto-\d{3}$/.test(data.eventId)
      && typeof data.zone === 'string' && data.zone.length > 0 && data.zone.length <= 100
      && typeof data.requestId === 'string' && uuidPattern.test(data.requestId)
      && Array.isArray(data.ids) && data.ids.length > 0 && data.ids.length <= 4
      && data.ids.every((id: unknown) => typeof id === 'string' && /^[1-9]\d{0,19}$/.test(id))) {
      const result = await reserveSeats(String(user.id), data.eventId, data.zone, [...new Set<string>(data.ids)], data.requestId);
      return Response.json(result, { status: result.code ? 201 : 409, headers });
    }
    if ((data?.action === 'approve' || data?.action === 'decline') && typeof data.code === 'string' && codePattern.test(data.code)) {
      await completeOrder(String(user.id), data.code, data.action);
      const order = await readOrder(String(user.id), data.code);
      if (order) return Response.json(order, { headers });
    }
    return Response.json({ error: 'No pudimos procesar esa selección.' }, { status: 400, headers });
  } catch (error) {
    const reason = error as { code?: string; message?: string };
    console.error('No se pudo tramitar la orden', reason.code ?? 'SERVICIO', reason.message?.match(/column '([a-z_]+)'/i)?.[1] ?? '');
    return offline();
  }
}
