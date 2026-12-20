import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { fileURLToPath } from 'node:url';
import { afterEach, describe, expect, it } from 'vitest';
import { loadAll, openDb, SCHEMA_VERSION } from './db.ts';

const fixture = (name: string) =>
  readFileSync(fileURLToPath(new URL(`../../tests/fixtures/${name}`, import.meta.url)), 'utf8');

let dir: string | null = null;
afterEach(() => {
  if (dir) rmSync(dir, { recursive: true, force: true });
  dir = null;
});

/** Skapar en databasfil med ett äldre schema från tests/fixtures. */
function oldDatabase(version: 0 | 1, extra = ''): string {
  dir = mkdtempSync(join(tmpdir(), 'konsult-'));
  const path = join(dir, 'app.db');
  const db = new DatabaseSync(path);
  db.exec(fixture(`v${version}-schema.sql`));
  db.exec(fixture(`v${version}-seed.sql`));
  db.exec(extra);
  db.close();
  return path;
}
const v0Database = (extra = '') => oldDatabase(0, extra);

describe('uppgradering från version 0', () => {
  it('gör uppdrag till projekt och behåller alla allokeringar', () => {
    const path = v0Database(
      `UPDATE allocation SET allocation_pct = 33 WHERE id = 1;
       INSERT INTO assignment (id, name, status) VALUES (6, 'Utan allokeringar', 'planned');`,
    );
    const db = openDb(path);
    const data = loadAll(db);
    expect((db.prepare('PRAGMA user_version').get() as any).user_version).toBe(SCHEMA_VERSION);
    expect(data.allocations).toHaveLength(140);
    expect(data.allocations.find((a) => a.id === 1)).toEqual({ id: 1, consultant_id: 1, project_id: 1, week: '2027-01', allocation_pct: 33 });

    const byName = Object.fromEntries(data.projects.map((p) => [p.name, p]));
    // Kundportal 2.0 har allokeringar v1–v12 2027: måndag v1 till söndag v12.
    expect(byName['Kundportal 2.0']).toEqual({
      id: 1, name: 'Kundportal 2.0', status: 'confirmed', start_date: '2027-01-04', end_date: '2027-03-28', description: null,
      depends_on: [],
    });
    expect(byName['Utan allokeringar']).toMatchObject({ status: 'planned' });
    const tables = db.prepare("SELECT name FROM sqlite_master WHERE type = 'table' ORDER BY name").all().map((r: any) => r.name);
    expect(tables).toEqual(['allocation', 'consultant', 'project', 'project_dependency']);
    expect(db.prepare('PRAGMA foreign_key_check').all()).toEqual([]);
    db.close();
  });

  it('gör inget med en databas som redan är uppgraderad', () => {
    const path = v0Database();
    openDb(path).close();
    const db = openDb(path);
    expect(loadAll(db).projects).toHaveLength(5);
    db.close();
  });
});

describe('uppgradering från version 1', () => {
  it('lägger till beroenden utan att röra befintlig data', () => {
    const path = oldDatabase(1);
    const db = openDb(path);
    expect((db.prepare('PRAGMA user_version').get() as any).user_version).toBe(SCHEMA_VERSION);
    const data = loadAll(db);
    expect(data.projects).toHaveLength(6);
    expect(data.allocations).toHaveLength(140);
    expect(data.projects.every((p) => Array.isArray(p.depends_on) && p.depends_on.length === 0)).toBe(true);
    db.prepare('INSERT INTO project_dependency (project_id, depends_on_id) VALUES (3, 2)').run();
    expect(loadAll(db).projects.find((p) => p.id === 3)!.depends_on).toEqual([2]);
    db.close();
    // Öppnas igen: inget händer.
    const again = openDb(path);
    expect(loadAll(again).projects.find((p) => p.id === 3)!.depends_on).toEqual([2]);
    again.close();
  });
});
