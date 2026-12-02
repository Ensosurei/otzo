import { getSessionAccount } from '@/lib/auth-session';
import { cancelCheckout, completeOrder, getSelectionWindow, listOrders, readOrder, reserveSeats, startSelectionWindow } from '@/lib/ticket-purchase';
import { describeDemoCard } from '@/lib/demo-cards';
import { getMongoDb } from '@/lib/mongodb';
import { cachedCatalog } from '@/lib/catalog-snapshot';
import { maxTicketsPerEvent } from '@/lib/purchase-data';

const headers = { 'Cache-Control': 'no-store' };
const codePattern = /^OT-[a-f0-9-]{36}$/i;
const uuidPattern = /^[a-f0-9-]{36}$/i;
const checkoutEvent = /^[a-zA-Z0-9_-]{1,80}$/;
const signIn = () => Response.json({ error: 'Inicia sesión para continuar.' }, { status: 401, headers });
const offline = () => Response.json({ error: 'No pudimos confirmar la operación. Puedes volver a intentarlo en unos segundos.' }, { status: 503, headers });
const eventUnavailable = () => Response.json({ error: 'Evento no disponible.' }, { status: 404, headers });

async function published(eventId: string) {
  try {
    const db = await getMongoDb();
    return !!await db.collection<{ _id: string }>('events').findOne({ _id: eventId, status: 'published' }, { projection: { _id: 1 } });
  } catch {
    return (await cachedCatalog()).some(event => event.id === eventId);
  }
}

export async function GET(request: Request) {
  try {
    const user = await getSessionAccount();
    if (!user) return signIn();
    const params = new URL(request.url).searchParams;
    const selection = params.get('seleccion');
    if (selection !== null) {
      if (!checkoutEvent.test(selection)) return eventUnavailable();
      return Response.json({ expiresAt: await getSelectionWindow(user.id, selection) }, { headers });
    }
    const code = params.get('orden');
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
    if (data?.action === 'cancel') {
      const target = typeof data.code === 'string' && codePattern.test(data.code) ? { code: data.code }
        : !data.code && typeof data.eventId === 'string' && checkoutEvent.test(data.eventId) ? { eventId: data.eventId } : null;
      if (!target) return Response.json({ error: 'No encontramos esa compra.' }, { status: 400, headers });
      const status = await cancelCheckout(String(user.id), target);
      if (status === 'signed-out') return signIn();
      if (status === 'missing') return Response.json({ error: 'No encontramos esa compra.' }, { status: 404, headers });
      if (status === 'paid') return Response.json({ error: 'El pago de esta compra ya se confirmó.' }, { status: 409, headers });
      if (status === 'expired') return Response.json({ error: 'El apartado ya venció.' }, { status: 410, headers });
      return Response.json({ cancelled: true }, { headers });
    }
    if (data?.action === 'start-selection' && typeof data.eventId === 'string' && checkoutEvent.test(data.eventId)) {
      if (!await published(data.eventId)) return eventUnavailable();
      const selection = await startSelectionWindow(user.id, data.eventId);
      return selection ? Response.json(selection, { headers })
        : Response.json({ error: 'No se puede iniciar esta selección.' }, { status: 409, headers });
    }
    if (data?.action === 'reserve' && Array.isArray(data.ids) && data.ids.length > maxTicketsPerEvent) {
      return Response.json({ error: `El máximo es de ${maxTicketsPerEvent} boletos por cuenta para este evento.` }, { status: 400, headers });
    }
    if (data?.action === 'reserve' && typeof data.eventId === 'string' && checkoutEvent.test(data.eventId)
      && typeof data.requestId === 'string' && uuidPattern.test(data.requestId)
      && Array.isArray(data.ids) && data.ids.length > 0 && data.ids.length <= maxTicketsPerEvent
      && data.ids.every((id: unknown) => typeof id === 'string' && /^[1-9]\d{0,19}$/.test(id))) {
      if (!await published(data.eventId)) return eventUnavailable();
      const result = await reserveSeats(String(user.id), data.eventId, [...new Set<string>(data.ids)], data.requestId);
      if (result.unavailableAccount) return signIn();
      if (result.expired) return Response.json({ error: 'Tu tiempo de selección ha terminado.' }, { status: 410, headers });
      if (result.remaining !== undefined) {
        return Response.json({ remaining: result.remaining, error: 'Actualizamos el número de boletos que puedes comprar para este evento.' },
          { status: 409, headers });
      }
      return Response.json(result, { status: result.code ? 201 : 409, headers });
    }
    if (data?.action === 'pay' && typeof data.code === 'string' && codePattern.test(data.code)) {
      const card = describeDemoCard(data.cardId);
      if (!card) return Response.json({ error: 'Ese método de pago no está disponible.' }, { status: 400, headers });
      await completeOrder(String(user.id), data.code, card.result);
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
