// Run from the project root with: node scripts/seed-concerts.cjs
require('@next/env').loadEnvConfig(process.cwd(), true);

const assert = require('node:assert/strict');
const mysql = require('mysql2/promise');
const { MongoClient } = require('mongodb');

const env = process.env;
const concerts = [
  {
    _id: 'otzo-demo-concierto-001', title: 'Concierto Demo OTZO', artist: 'Artista Demo OTZO',
    venueId: 'otzo-demo-recinto-001', venue: 'Recinto Demo OTZO', city: 'Culiacán',
    startsAt: '2027-02-14T03:00:00Z', description: 'Concierto de apertura de la demostración.',
    image: 'https://images.unsplash.com/photo-1459749411175-04bf5292ceea?auto=format&fit=crop&w=1200&q=85',
    mapId: 'otzo-demo-mapa-001',
    prices: [700], seatsPerZone: 3,
  },
  {
    _id: 'otzo-demo-concierto-002', title: 'Circuito Eléctrico', artist: 'Los Voltios',
    venueId: 'otzo-demo-recinto-002', venue: 'Foro del Mar', city: 'Mazatlán',
    startsAt: '2027-03-21T03:00:00Z', description: 'Synth-pop y luces de neón en el Foro del Mar.',
    image: 'https://images.unsplash.com/photo-1501386761578-eac5c94b800a?auto=format&fit=crop&w=1200&q=85',
    prices: [820, 680, 740, 560],
  },
  {
    _id: 'otzo-demo-concierto-003', title: 'Noches de Bronce', artist: 'Ensamble Bruma',
    venueId: 'otzo-demo-recinto-003', venue: 'Auditorio Brisa', city: 'Los Mochis',
    startsAt: '2027-04-18T02:30:00Z', description: 'Una noche de jazz en vivo con el Ensamble Bruma.',
    image: 'https://images.unsplash.com/photo-1503095396549-807759245b35?auto=format&fit=crop&w=1200&q=85',
    prices: [850, 650, 750, 550],
  },
];
const zones = [
  ['general-a', 'General A'], ['general-b', 'General B'],
  ['grada-preferente', 'Grada preferente'], ['grada-general', 'Grada general'],
];

async function seed() {
  assert.equal(env.TIDB_DATABASE || 'ticket_otzo', 'ticket_otzo');
  assert.equal(env.MONGODB_DB || 'ticket_otzo', 'ticket_otzo');
  const client = new MongoClient(env.MONGODB_URI, { serverSelectionTimeoutMS: 10000 });
  let sql;
  try {
    const mongo = client.db('ticket_otzo');
    await mongo.command({ ping: 1 });
    sql = await mysql.createConnection({
      host: env.TIDB_HOST, port: +env.TIDB_PORT || 4000, user: env.TIDB_USER, password: env.TIDB_PASSWORD,
      database: 'ticket_otzo', connectTimeout: 10000, ssl: { minVersion: 'TLSv1.2' },
    });
    for (const concert of concerts) {
      const { _id, title, artist, venueId, venue, city, startsAt, description, image, prices, seatsPerZone = 4, mapId = `mapa-${_id}` } = concert;
      const sections = zones.slice(0, prices.length).map(([sectionId, name], i) => ({
        sectionId, name, rows: [{
          label: String.fromCharCode(65 + i),
          seats: Array.from({ length: seatsPerZone }, (_, seat) => String(seat + 1)),
        }],
      }));
      const seats = sections.flatMap(({ sectionId, name, rows: [row] }, i) =>
        row.seats.map(number => [_id, venueId, sectionId, name, row.label, number, prices[i]]),
      );
      await sql.query(
        'INSERT INTO ticket_seats (event_id, venue_id, section_id, zone_name, row_label, seat_number, price_amount) VALUES ? ON DUPLICATE KEY UPDATE seat_id=seat_id',
        [seats],
      );
      const session = client.startSession();
      try {
        await session.withTransaction(async () => {
          await mongo.collection('venues').updateOne({ _id: venueId }, { $setOnInsert: { name: venue, address: { city, state: 'Sinaloa', country: 'MX' }, images: [] } }, { upsert: true, session });
          await mongo.collection('seat_maps').updateOne({ _id: mapId }, { $setOnInsert: { eventId: _id, venueId, version: 1, sections } }, { upsert: true, session });
          await mongo.collection('events').updateOne({ _id }, { $setOnInsert: {
            title, artists: [{ name: artist }], category: 'Música', venueId, startsAt: new Date(startsAt),
            description, images: [{ url: image }], status: 'published', updatedAt: new Date(),
          } }, { upsert: true, session });
        });
      } finally {
        await session.endSession();
      }
    }
    const ids = concerts.map(concert => concert._id);
    assert.equal(await mongo.collection('events').countDocuments({ _id: { $in: ids }, status: 'published' }), 3);
    const [rows] = await sql.query('SELECT event_id, COUNT(*) AS seats FROM ticket_seats WHERE event_id IN (?) GROUP BY event_id ORDER BY event_id', [ids]);
    assert.deepEqual(rows.map(row => Number(row.seats)), [3, 16, 16]);
    console.log('Tres conciertos y 35 asientos verificados.');
  } finally {
    await sql?.end();
    await client.close();
  }
}

seed().catch(error => {
  console.error('No se pudo completar la carga:', error.code || error.name);
  process.exitCode = 1;
});
