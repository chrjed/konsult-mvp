import Fastify from 'fastify';
import { type AllocationInput, type Db, loadAll, reseed, setAllocation, ValidationError } from './db.ts';

export function buildApp(db: Db) {
  const app = Fastify({ logger: false });

  app.setErrorHandler((err, _req, reply) => {
    if (err instanceof ValidationError) return reply.status(400).send({ error: err.message });
    const status = (err as { statusCode?: number }).statusCode ?? 500;
    return reply.status(status).send({ error: status === 500 ? 'Internt fel' : (err as Error).message });
  });

  // All data på en gång. Datamängden är liten; klienten räknar matrisen själv.
  app.get('/api/data', async () => loadAll(db));

  // Sätt en allokering. allocation_pct = 0 tar bort den. Svarar med all data.
  app.put<{ Body: AllocationInput }>('/api/allocations', async (req) => {
    setAllocation(db, req.body ?? ({} as AllocationInput));
    return loadAll(db);
  });

  // Återställ till seed-data (för demo).
  app.post('/api/reset', async () => {
    reseed(db);
    return loadAll(db);
  });

  return app;
}
