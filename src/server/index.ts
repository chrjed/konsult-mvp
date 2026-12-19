import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { buildApp } from './app.ts';
import { openDb } from './db.ts';
import { serveStatic } from './static.ts';

const port = Number(process.env.PORT ?? 3001);
const db = openDb(process.env.DB_PATH ?? 'data/app.db');
const app = buildApp(db);

// Finns en byggd klient i dist/ serveras den härifrån (npm start).
// Under utveckling (npm run dev) serverar Vite klienten i stället.
const dist = fileURLToPath(new URL('../../dist', import.meta.url));
const withClient = existsSync(dist) && process.env.NO_CLIENT !== '1';
if (withClient) serveStatic(app, dist);

app.listen({ port, host: '127.0.0.1' }).then(() => {
  console.log(withClient ? `Appen körs: öppna http://localhost:${port}` : `API på http://127.0.0.1:${port}`);
});
