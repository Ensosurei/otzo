// Run from the project root with: node scripts/seed-concerts.cjs
require('@next/env').loadEnvConfig(process.cwd(), true);

const assert = require('node:assert/strict');
const mysql = require('mysql2/promise');
const { MongoClient } = require('mongodb');
const sections = require('../src/lib/stadium-sections.json');

const env = process.env;
const concerts = [
  {
    key: '001', title: 'The Black Parade', artist: 'My Chemical Romance',
    venue: 'Recinto Demo OTZO', city: 'Culiacán', startsAt: '2027-02-14T03:00:00Z', variation: 0,
    image: 'https://images.unsplash.com/photo-1459749411175-04bf5292ceea?auto=format&fit=crop&w=1200&q=85',
  },
  {
    key: '002', title: 'BTS: Noche de K-pop', artist: 'BTS',
    venue: 'Foro del Mar', city: 'Mazatlán', startsAt: '2027-03-21T03:00:00Z', variation: 55,
    image: 'https://images.unsplash.com/photo-1501386761578-eac5c94b800a?auto=format&fit=crop&w=1200&q=85',
  },
  {
    key: '003', title: 'Young Miko: En vivo', artist: 'Young Miko',
    venue: 'Auditorio Brisa', city: 'Los Mochis', startsAt: '2027-04-18T02:30:00Z', variation: 25,
    image: 'https://images.unsplash.com/photo-1503095396549-807759245b35?auto=format&fit=crop&w=1200&q=85',
  },
];
const sectionNames = new Set(sections.map(section => section.name));
const priceByGroup = { grada: 450, cabecera: 620, vista: 760, pista: 950, platea: 1090, palco: 1280 };
const demoBuyer = 'otzo-demo-fixture';
const occupiedZones = [['General B', 1], ['Pista A02', 2], ['Platea P01', 4]];

function ticketPrice(section, index, variation) {
  if (section.name === 'General B') return 700;
  if (section.name === 'General A') return 740;
  return priceByGroup[section.group] + (index % 5) * 25 + variation;
}

async function putInventory(sql, eventId, venueId, variation) {
  const [existing] = await sql.execute(
    'SELECT zone_name, section_id, row_label, seat_number, status, price_amount FROM ticket_seats WHERE event_id = ? FOR UPDATE',
    [eventId],
  );
  const byZone = Map.groupBy(existing, row => row.zone_name);
  const added = [];
  const mapped = [];
  for (const [index, section] of sections.entries()) {
    const stock = byZone.get(section.name) ?? [];
    const target = 4;
    const price = ticketPrice(section, index, variation);
    if (stock.some(row => row.status === 'AVAILABLE' && (row.section_id !== section.id || Number(row.price_amount) !== price))) {
      mapped.push([section.id, price, eventId, section.name]);
    }
    const occupied = new Set(stock.filter(row => row.row_label === 'A').map(row => row.seat_number));
    for (let candidate = 1, count = stock.length; count < target; candidate++) {
      const number = String(candidate);
      if (occupied.has(number)) continue;
      added.push([eventId, venueId, section.id, section.name, 'A', number, price]);
      count++;
    }
  }
  for (const args of mapped) {
    await sql.execute(
      "UPDATE ticket_seats SET section_id = ?, price_amount = ? WHERE event_id = ? AND zone_name = ? AND status = 'AVAILABLE'",
      args,
    );
  }
  if (added.length) {
    await sql.query(
      'INSERT INTO ticket_seats (event_id, venue_id, section_id, zone_name, row_label, seat_number, price_amount) VALUES ?',
      [added],
    );
  }
}

async function putDemoOrder(sql, eventId, key) {
  const orderCode = `DEMO-OTZO-${key}`;
  const [existing] = await sql.execute('SELECT order_id FROM ticket_orders WHERE order_code = ?', [orderCode]);
  if (!existing.length) {
    const chosen = [];
    for (const [name, count] of occupiedZones) {
      const [available] = await sql.query(
        "SELECT seat_id, price_amount FROM ticket_seats WHERE event_id = ? AND zone_name = ? AND status = 'AVAILABLE' ORDER BY seat_id LIMIT ? FOR UPDATE",
        [eventId, name, count],
      );
      assert.equal(available.length, count, `Disponibilidad inicial insuficiente en ${name}`);
      chosen.push(...available);
    }
    const total = chosen.reduce((sum, row) => sum + Number(row.price_amount), 0);
    const [order] = await sql.execute(
      `INSERT INTO ticket_orders (order_code, user_id, status, subtotal, total_amount, idempotency_key, hold_expires_at, paid_at)
       VALUES (?, ?, 'PAID', ?, ?, ?, UTC_TIMESTAMP(), UTC_TIMESTAMP())`,
      [orderCode, demoBuyer, total, total, `fixture-${orderCode}`],
    );
    const items = chosen.map((seat, index) => [
      order.insertId, seat.seat_id, eventId, seat.price_amount, `${orderCode}-T${index + 1}`,
    ]);
    await sql.query('INSERT INTO ticket_order_items (order_id, seat_id, event_id, unit_price, ticket_id) VALUES ?', [items]);
    await sql.query("UPDATE ticket_seats SET status = 'SOLD', sold_at = UTC_TIMESTAMP() WHERE seat_id IN (?)", [chosen.map(seat => seat.seat_id)]);
  }

  const [items] = await sql.execute(
    `SELECT i.ticket_id, CAST(i.order_item_id AS CHAR) AS item_id, CAST(i.seat_id AS CHAR) AS seat_id,
     CAST(o.order_id AS CHAR) AS order_id, o.paid_at
     FROM ticket_order_items i JOIN ticket_orders o ON o.order_id = i.order_id
     WHERE o.order_code = ? AND o.user_id = ? AND i.event_id = ?`,
    [orderCode, demoBuyer, eventId],
  );
  assert.equal(items.length, occupiedZones.reduce((sum, [, count]) => sum + count, 0));
  return items;
}

async function seedConcert(sql, mongo, client, concert) {
  const { key, title, artist, venue, city, startsAt, image, variation } = concert;
  const eventId = `otzo-demo-concierto-${key}`;
  const venueId = `otzo-demo-recinto-${key}`;
  const mapId = key === '001' ? 'otzo-demo-mapa-001' : `mapa-${eventId}`;
  let tickets;
  let stock;
  await sql.beginTransaction();
  try {
    await putInventory(sql, eventId, venueId, variation);
    tickets = await putDemoOrder(sql, eventId, key);
    [stock] = await sql.execute(
      'SELECT zone_name, row_label, seat_number, status, price_amount FROM ticket_seats WHERE event_id = ? ORDER BY row_label, seat_number',
      [eventId],
    );
    const mapStock = stock.filter(seat => sectionNames.has(seat.zone_name));
    assert.equal(new Set(mapStock.map(seat => seat.zone_name)).size, sections.length);
    await sql.commit();
  } catch (error) {
    await sql.rollback();
    throw error;
  }

  const stockByZone = Map.groupBy(stock, seat => seat.zone_name);
  const seatMap = sections.map(section => ({
    sectionId: section.id, name: section.name, group: section.group, label: section.label,
    rows: [...Map.groupBy(stockByZone.get(section.name) ?? [], seat => seat.row_label)]
      .map(([label, seats]) => ({ label, seats: seats.map(seat => seat.seat_number) })),
  }));
  const session = client.startSession();
  try {
    await session.withTransaction(async () => {
      await mongo.collection('venues').updateOne({ _id: venueId }, { $set: { name: venue, 'address.city': city, 'address.state': 'Sinaloa', 'address.country': 'MX' } }, { upsert: true, session });
      await mongo.collection('seat_maps').updateOne({ _id: mapId }, { $set: { eventId, venueId, version: 2, sections: seatMap } }, { upsert: true, session });
      await mongo.collection('events').updateOne({ _id: eventId }, { $setOnInsert: { images: [{ url: image }] }, $set: {
        title, artists: [{ name: artist }], category: 'Música', venueId, startsAt: new Date(startsAt),
        description: `Concierto ficticio de ${artist} para la demostración de Ticket OTZO.`,
        status: 'published', isDemo: true, updatedAt: new Date(),
      } }, { upsert: true, session });
      await mongo.collection('tickets').bulkWrite(tickets.map(ticket => ({
        updateOne: { filter: { _id: ticket.ticket_id }, update: { $setOnInsert: {
          eventId, orderId: ticket.order_id, orderItemId: ticket.item_id, userId: demoBuyer,
          seatIds: [ticket.seat_id], ticketCode: ticket.ticket_id, status: 'issued', isDemo: true, issuedAt: ticket.paid_at,
        } }, upsert: true },
      })), { session });
    });
  } finally {
    await session.endSession();
  }
  const [event, map] = await Promise.all([
    mongo.collection('events').findOne({ _id: eventId, isDemo: true }),
    mongo.collection('seat_maps').findOne({ _id: mapId }),
  ]);
  assert.equal(event?.artists[0].name, artist);
  assert.equal(map?.sections.length, sections.length);
  const availableGeneral = stock.filter(seat => seat.zone_name === 'General B' && seat.status === 'AVAILABLE');
  assert.ok(availableGeneral.length && availableGeneral.every(seat => Number(seat.price_amount) === 700));
  console.log(`${artist}: ${sections.length} zonas, ${stock.length} asientos, General B $700 MXN.`);
}

async function seed() {
  assert.equal(env.TIDB_DATABASE || 'ticket_otzo', 'ticket_otzo');
  assert.equal(env.MONGODB_DB || 'ticket_otzo', 'ticket_otzo');
  assert.equal(sectionNames.size, sections.length);
  const client = new MongoClient(env.MONGODB_URI, { serverSelectionTimeoutMS: 10000 });
  let sql;
  try {
    const mongo = client.db('ticket_otzo');
    await mongo.command({ ping: 1 });
    sql = await mysql.createConnection({
      host: env.TIDB_HOST, port: +env.TIDB_PORT || 4000, user: env.TIDB_USER, password: env.TIDB_PASSWORD,
      database: 'ticket_otzo', connectTimeout: 10000, timezone: 'Z', ssl: { minVersion: 'TLSv1.2' },
    });
    await sql.query("SET SESSION time_zone = '+00:00'");
    for (const concert of concerts) await seedConcert(sql, mongo, client, concert);
  } finally {
    await sql?.end();
    await client.close();
  }
}

seed().catch(error => {
  console.error('No se pudo completar la carga:', error.code || error.name);
  process.exitCode = 1;
});
