import 'server-only';

import { MongoClient, type Db } from 'mongodb';

const uri = process.env.MONGODB_URI;
const databaseName = process.env.MONGODB_DB || 'ticket_otzo';

type MongoGlobal = typeof globalThis & {
  otzoMongoClientPromise?: Promise<MongoClient>;
};

const mongoGlobal = globalThis as MongoGlobal;

export function getMongoClient(): Promise<MongoClient> {
  if (!uri) {
    throw new Error('MongoDB no está configurado. Define MONGODB_URI en el entorno del servidor.');
  }

  if (!mongoGlobal.otzoMongoClientPromise) {
    const client = new MongoClient(uri, { serverSelectionTimeoutMS: 8000 });
    mongoGlobal.otzoMongoClientPromise = client.connect().catch((error: unknown) => {
      mongoGlobal.otzoMongoClientPromise = undefined;
      throw error;
    });
  }
  return mongoGlobal.otzoMongoClientPromise;
}

export async function getMongoDb(): Promise<Db> {
  const client = await getMongoClient();
  return client.db(databaseName);
}

export async function getTicketOtzoCollections() {
  const db = await getMongoDb();
  return {
    events: db.collection('events'),
    venues: db.collection('venues'),
    seatMaps: db.collection('seat_maps'),
    tickets: db.collection('tickets'),
  };
}
