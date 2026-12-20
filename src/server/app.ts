import Fastify from 'fastify';
import {
  type AllocationInput,
  createConsultant,
  createProject,
  type Db,
  deleteConsultant,
  deleteProject,
  loadAll,
  NotFoundError,
  reseed,
  setAllocation,
  updateConsultant,
  updateProject,
  ValidationError,
} from './db.ts';

export function buildApp(db: Db) {
  const app = Fastify({ logger: false });

  app.setErrorHandler((err, _req, reply) => {
    if (err instanceof ValidationError) return reply.status(400).send({ error: err.message, fields: err.fields });
    if (err instanceof NotFoundError) return reply.status(404).send({ error: err.message });
    const status = (err as { statusCode?: number }).statusCode ?? 500;
    return reply.status(status).send({ error: status === 500 ? 'Internt fel' : (err as Error).message });
  });

  const parseId = (raw: string, notFound: string) => {
    const id = Number(raw);
    if (!Number.isInteger(id)) throw new NotFoundError(notFound);
    return id;
  };
  const projectId = (raw: string) => parseId(raw, 'Projektet finns inte');
  const consultantId = (raw: string) => parseId(raw, 'Konsulten finns inte');

  // All data på en gång. Datamängden är liten; klienten räknar matrisen själv.
  app.get('/api/data', async () => loadAll(db));

  // Sätt en allokering. allocation_pct = 0 tar bort den. Svarar med all data.
  app.put<{ Body: AllocationInput }>('/api/allocations', async (req) => {
    setAllocation(db, req.body ?? ({} as AllocationInput));
    return loadAll(db);
  });

  // Projekt. Alla svarar med all data, plus id för ett nytt projekt.
  app.post('/api/projects', async (req) => {
    const id = createProject(db, req.body);
    return { ...loadAll(db), id };
  });

  app.put<{ Params: { id: string } }>('/api/projects/:id', async (req) => {
    updateProject(db, projectId(req.params.id), req.body);
    return loadAll(db);
  });

  app.delete<{ Params: { id: string } }>('/api/projects/:id', async (req) => {
    deleteProject(db, projectId(req.params.id));
    return loadAll(db);
  });

  // Konsulter. Alla svarar med all data, plus id för en ny konsult.
  app.post('/api/consultants', async (req) => {
    const id = createConsultant(db, req.body);
    return { ...loadAll(db), id };
  });

  app.put<{ Params: { id: string } }>('/api/consultants/:id', async (req) => {
    updateConsultant(db, consultantId(req.params.id), req.body);
    return loadAll(db);
  });

  app.delete<{ Params: { id: string } }>('/api/consultants/:id', async (req) => {
    deleteConsultant(db, consultantId(req.params.id));
    return loadAll(db);
  });

  // Återställ till seed-data (för demo).
  app.post('/api/reset', async () => {
    reseed(db);
    return loadAll(db);
  });

  return app;
}
