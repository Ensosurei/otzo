# MongoDB para Ticket OTZO

Esta guía define cómo preparar MongoDB Atlas de acuerdo con el documento de definición y justificación. MongoDB es la fuente para datos descriptivos y lecturas rápidas; TiDB conserva inventario, apartados, órdenes, tarifas, pagos y estados que requieren consistencia.

## Base de datos y conexión

- Nombre sugerido de la base: `ticket_otzo`.
- Variables del servidor: `MONGODB_URI` y `MONGODB_DB` en `.env.local`.
- `.env.local` no se sube a Git. Usa el usuario de base de datos de Atlas y una contraseña generada para la aplicación; no uses ni pegues aquí la contraseña de la cuenta institucional.
- En Atlas, permite el acceso de red desde el entorno donde se ejecute la app y concede al usuario de aplicación permisos de lectura/escritura solo sobre `ticket_otzo`.
- El helper [`src/lib/mongodb.ts`](src/lib/mongodb.ts) abre y reutiliza el cliente en el servidor. No importarlo desde componentes cliente ni exponer la URI con `NEXT_PUBLIC_`.

Ejemplo de configuración (reemplaza los marcadores en tu `.env.local`):

```dotenv
MONGODB_URI=mongodb+srv://<usuario-app>:<password-url-encoded>@<cluster>.mongodb.net/?retryWrites=true&w=majority
MONGODB_DB=ticket_otzo
```

Codifica caracteres especiales de la contraseña para que formen una URI válida. Reinicia `npm run dev` después de cambiar variables.

## Colecciones: 4

| Colección | Contenido y responsabilidad | Enlace con TiDB |
| --- | --- | --- |
| `events` | Nombre del concierto, artistas, descripción, fecha, imágenes y `venueId`. Sin inventario ni precios autoritativos. | `_id` corresponde a `ticket_seats.event_id` y `ticket_orders`/`ticket_order_items.event_id`. |
| `venues` | Recinto, dirección, ciudad, ubicación e imágenes generales. | `_id` corresponde a `ticket_seats.venue_id`. |
| `seat_maps` | Geometría del escenario, zonas, filas y etiquetas de asientos. No guardar aquí su disponibilidad actual. | `eventId` comparte el ID usado por `ticket_seats.event_id`; `sectionId` por `ticket_seats.section_id`. |
| `tickets` | Boletos digitales emitidos tras confirmar el pago. | `orderId` y `orderItemId` enlazan la orden; `ticketId` se guarda en `ticket_order_items.ticket_id`. |

Los artistas se guardan como datos embebidos de `events` porque el documento los describe como parte del catálogo. La caché de disponibilidad es un resultado derivado para archivos estáticos/CDN; no es una quinta colección ni reemplaza la disponibilidad transaccional de TiDB.

## Documentos sugeridos

`events`:

```json
{
  "_id": "evento-2027-001",
  "title": "Concierto de ejemplo",
  "artists": [{ "name": "Artista", "imageUrl": "https://..." }],
  "description": "Descripción del evento",
  "category": "Música",
  "startsAt": "2027-02-13T20:00:00.000Z",
  "venueId": "recinto-001",
  "images": [{ "url": "https://...", "alt": "Escenario" }],
  "status": "published",
  "updatedAt": "2026-12-01T00:00:00.000Z"
}
```

`venues`:

```json
{
  "_id": "recinto-001",
  "name": "Recinto de ejemplo",
  "address": { "street": "", "city": "Ciudad de México", "state": "CDMX", "country": "MX" },
  "location": { "type": "Point", "coordinates": [-99.1, 19.4] },
  "images": [],
  "updatedAt": "2026-12-01T00:00:00.000Z"
}
```

`seat_maps`:

```json
{
  "_id": "mapa-evento-2027-001-v1",
  "eventId": "evento-2027-001",
  "venueId": "recinto-001",
  "version": 1,
  "sections": [{ "sectionId": "general-a", "name": "General A", "rows": [] }],
  "updatedAt": "2026-12-01T00:00:00.000Z"
}
```

`tickets`:

```json
{
  "_id": "boleto-uuid",
  "orderId": "orden-123",
  "orderItemId": "partida-456",
  "userId": "usuario-789",
  "eventId": "evento-2027-001",
  "seatIds": [12345],
  "ticketCode": "OTZO-ABC123",
  "status": "issued",
  "issuedAt": "2026-12-01T00:00:00.000Z"
}
```

No guardes números de tarjeta ni códigos de seguridad en ninguna colección. Emite el boleto solo después de que TiDB registre el pago aprobado. La emisión debe ser idempotente para evitar duplicados al reintentar.

## Índices recomendados

Créelos en Atlas Data Explorer o en `mongosh` después de crear los documentos:

```javascript
db.events.createIndex({ status: 1, startsAt: 1 });
db.events.createIndex({ venueId: 1 });
db.venues.createIndex({ location: "2dsphere" });
db.seat_maps.createIndex({ eventId: 1 }, { unique: true });
db.tickets.createIndex({ ticketCode: 1 }, { unique: true });
db.tickets.createIndex({ orderId: 1, orderItemId: 1 }, { unique: true });
db.tickets.createIndex({ userId: 1, issuedAt: -1 });
```

MongoDB crea las colecciones al insertar el primer documento. Los índices de `tickets` con unicidad ayudan a que los reintentos no emitan el mismo boleto dos veces.

## Preparación en Atlas

1. Abre el clúster de Ticket OTZO en Atlas y confirma que esté disponible.
2. Crea un Database User dedicado a la app con permisos limitados sobre `ticket_otzo`.
3. Agrega a Network Access la IP de desarrollo/despliegue que corresponda; evita permitir todas las IPs en producción.
4. Copia la URI del clúster a `.env.local` como `MONGODB_URI` y define `MONGODB_DB=ticket_otzo`.
5. Crea las cuatro colecciones o deja que Atlas las cree al insertar documentos; crea los índices anteriores.
6. Reinicia la app y usa el helper de servidor para conectar desde Route Handlers autenticados.

La conexión está preparada en el código, pero no se considera activa hasta que se configure la URI y la app la use desde una ruta de servidor. No agregues credenciales reales al repositorio ni al chat.
