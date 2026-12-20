// Tunt datalager ovanpå SQLite. Validering återanvänder domänmodulen; ingen beräkning av status här.
import { existsSync, mkdirSync, readFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { fileURLToPath } from 'node:url';
import { type ConsultantErrors, normalizeConsultant, validateConsultant } from '../domain/consultants.ts';
import { dependencyError } from '../domain/dependencies.ts';
import {
  allocationsOutside,
  isWeekInProject,
  normalizeProject,
  type ProjectErrors,
  validateProject,
} from '../domain/projects.ts';
import type { Allocation, Consultant, ConsultantInput, Project, ProjectInput } from '../domain/types.ts';
import { isValidWeek, weekBounds, weekOfDate } from '../domain/week.ts';

const sqlFile = (name: string) =>
  readFileSync(fileURLToPath(new URL(`../../db/${name}`, import.meta.url)), 'utf8');

export type Db = DatabaseSync;

export const SCHEMA_VERSION = 2;

/** Öppnar databasen. En ny databas (eller ':memory:') får schema och seed-data; en äldre uppgraderas. */
export function openDb(path: string): Db {
  const isNew = path === ':memory:' || !existsSync(path);
  if (path !== ':memory:') mkdirSync(dirname(path), { recursive: true });
  const db = new DatabaseSync(path);
  db.exec('PRAGMA foreign_keys = ON');
  if (isNew) reseed(db);
  else migrate(db);
  return db;
}

export function reseed(db: Db): void {
  db.exec(sqlFile('schema.sql'));
  db.exec(sqlFile('seed.sql'));
}

const tableExists = (db: Db, name: string) =>
  Boolean(db.prepare("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = ?").get(name));

const userVersion = (db: Db) => Number((db.prepare('PRAGMA user_version').get() as { user_version: number }).user_version);

/** Uppgraderar en befintlig databas steg för steg till SCHEMA_VERSION. */
export function migrate(db: Db, now: Date = new Date()): void {
  if (userVersion(db) < 1 && tableExists(db, 'assignment')) migrateV0(db, now);
  if (userVersion(db) < 2) migrateV1(db);
}

/**
 * Version 1 → 2: projektberoenden (tabellen project_dependency). Befintliga projekt får inga beroenden.
 */
function migrateV1(db: Db): void {
  db.exec(`BEGIN;
           CREATE TABLE IF NOT EXISTS project_dependency (
             project_id    INTEGER NOT NULL REFERENCES project(id) ON DELETE CASCADE,
             depends_on_id INTEGER NOT NULL REFERENCES project(id) ON DELETE CASCADE,
             PRIMARY KEY (project_id, depends_on_id),
             CHECK (project_id <> depends_on_id)
           );
           PRAGMA user_version = 2;
           COMMIT;`);
}

/**
 * Version 0 → 1: tabellen assignment (uppdrag) blir project med start- och slutdatum.
 * Datumen sätts till måndagen i första och söndagen i sista veckan med allokeringar.
 * Projekt utan allokeringar får innevarande vecka.
 * Skapar tabellerna enligt nuvarande schema.sql, så databasen hamnar direkt på senaste versionen.
 */
function migrateV0(db: Db, now: Date): void {

  const old = db
    .prepare(
      `SELECT a.id, a.name, a.status, MIN(al.week) AS first_week, MAX(al.week) AS last_week
       FROM assignment a LEFT JOIN allocation al ON al.assignment_id = a.id GROUP BY a.id`,
    )
    .all() as unknown as { id: number; name: string; status: string; first_week: string | null; last_week: string | null }[];
  const thisWeek = weekOfDate(now);

  db.exec('PRAGMA foreign_keys = OFF');
  try {
    db.exec('BEGIN');
    db.exec(`DROP INDEX IF EXISTS idx_allocation_week;
             DROP INDEX IF EXISTS idx_allocation_consultant_week;
             ALTER TABLE allocation RENAME TO allocation_v0;
             ALTER TABLE assignment RENAME TO assignment_v0;`);
    db.exec(sqlFile('schema.sql')); // skapar project, allocation och index, sätter user_version
    const insert = db.prepare(
      'INSERT INTO project (id, name, status, start_date, end_date, description) VALUES (?, ?, ?, ?, ?, NULL)',
    );
    for (const p of old) {
      const name = p.name.trim().slice(0, 100) || `Projekt ${p.id}`;
      insert.run(p.id, name, p.status, weekBounds(p.first_week ?? thisWeek).monday, weekBounds(p.last_week ?? thisWeek).sunday);
    }
    db.exec(`INSERT INTO allocation (id, consultant_id, project_id, week, allocation_pct)
               SELECT id, consultant_id, assignment_id, week, allocation_pct FROM allocation_v0;
             DROP TABLE allocation_v0;
             DROP TABLE assignment_v0;`);
    db.exec('COMMIT');
  } catch (e) {
    db.exec('ROLLBACK');
    throw e;
  } finally {
    db.exec('PRAGMA foreign_keys = ON');
  }
}

export interface AllData {
  consultants: Consultant[];
  projects: Project[];
  allocations: Allocation[];
}

const loadAllocations = (db: Db) =>
  db
    .prepare('SELECT id, consultant_id, project_id, week, allocation_pct FROM allocation ORDER BY week, id')
    .all() as unknown as Allocation[];

export function loadAll(db: Db): AllData {
  const consultants = (
    db.prepare('SELECT id, name, role, skills, capacity_pct FROM consultant ORDER BY name').all() as unknown as (Omit<
      Consultant,
      'skills'
    > & { skills: string })[]
  ).map((c) => ({ ...c, skills: JSON.parse(c.skills) as string[] }));
  const deps = new Map<number, number[]>();
  for (const row of db
    .prepare('SELECT project_id, depends_on_id FROM project_dependency ORDER BY project_id, depends_on_id')
    .all() as unknown as { project_id: number; depends_on_id: number }[]) {
    deps.set(row.project_id, [...(deps.get(row.project_id) ?? []), row.depends_on_id]);
  }
  const projects = (
    db
      .prepare('SELECT id, name, status, start_date, end_date, description FROM project ORDER BY start_date, name')
      .all() as unknown as Project[]
  ).map((p) => ({ ...p, depends_on: deps.get(p.id) ?? [] }));
  return { consultants, projects, allocations: loadAllocations(db) };
}

export class ValidationError extends Error {
  readonly fields?: ProjectErrors | ConsultantErrors;
  constructor(message: string, fields?: ProjectErrors | ConsultantErrors) {
    super(message);
    this.fields = fields;
  }
}

export class NotFoundError extends Error {}

const getProject = (db: Db, id: number) =>
  db.prepare('SELECT id, name, status, start_date, end_date, description FROM project WHERE id = ?').get(id) as
    | Project
    | undefined;

// --- Allokeringar ---

export interface AllocationInput {
  consultant_id: number;
  project_id: number;
  week: string;
  allocation_pct: number;
}

/** Sätter allokeringen för (konsult, projekt, vecka). 0 % tar bort raden. */
export function setAllocation(db: Db, input: AllocationInput): void {
  const { consultant_id, project_id, week, allocation_pct } = input;
  if (!Number.isInteger(consultant_id) || !Number.isInteger(project_id)) {
    throw new ValidationError('consultant_id och project_id måste vara heltal');
  }
  if (typeof week !== 'string' || !isValidWeek(week)) throw new ValidationError(`Ogiltig vecka: ${String(week)}`);
  if (!Number.isInteger(allocation_pct) || allocation_pct < 0 || allocation_pct > 100) {
    throw new ValidationError('allocation_pct måste vara ett heltal 0–100');
  }
  if (!db.prepare('SELECT 1 FROM consultant WHERE id = ?').get(consultant_id)) {
    throw new ValidationError(`Okänd konsult ${consultant_id}`);
  }
  const project = getProject(db, project_id);
  if (!project) throw new ValidationError(`Okänt projekt ${project_id}`);

  if (allocation_pct === 0) {
    db.prepare('DELETE FROM allocation WHERE consultant_id = ? AND project_id = ? AND week = ?').run(
      consultant_id,
      project_id,
      week,
    );
    return;
  }
  if (!isWeekInProject(project, week)) {
    throw new ValidationError(
      `Vecka ${week} ligger utanför projektet ${project.name} (${project.start_date} – ${project.end_date})`,
    );
  }
  db.prepare(
    `INSERT INTO allocation (consultant_id, project_id, week, allocation_pct) VALUES (?, ?, ?, ?)
     ON CONFLICT (consultant_id, project_id, week) DO UPDATE SET allocation_pct = excluded.allocation_pct`,
  ).run(consultant_id, project_id, week, allocation_pct);
}

// --- Projekt ---

/** Validerar indata, inklusive beroenden (okända projekt, sig självt, cirklar). `id` null = nytt projekt. */
function checkedInput(db: Db, id: number | null, raw: unknown): ProjectInput {
  const input = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const errors = validateProject(input);
  if (Object.keys(errors).length > 0) throw new ValidationError('Projektet har ogiltiga fält', errors);
  const depError = dependencyError(id, input.depends_on, loadAll(db).projects);
  if (depError) throw new ValidationError(depError, { depends_on: depError });
  return normalizeProject(input as unknown as ProjectInput);
}

/** Ersätter projektets beroenden. Anropas inte om fältet saknas, då behålls de befintliga. */
function setDependencies(db: Db, id: number, dependsOn: readonly number[]): void {
  db.prepare('DELETE FROM project_dependency WHERE project_id = ?').run(id);
  const insert = db.prepare('INSERT INTO project_dependency (project_id, depends_on_id) VALUES (?, ?)');
  for (const dep of dependsOn) insert.run(id, dep);
}

function inTransaction<T>(db: Db, fn: () => T): T {
  db.exec('BEGIN');
  try {
    const result = fn();
    db.exec('COMMIT');
    return result;
  } catch (e) {
    db.exec('ROLLBACK');
    throw e;
  }
}

export function createProject(db: Db, raw: unknown): number {
  const p = checkedInput(db, null, raw);
  return inTransaction(db, () => {
    const result = db
      .prepare('INSERT INTO project (name, status, start_date, end_date, description) VALUES (?, ?, ?, ?, ?)')
      .run(p.name, p.status, p.start_date, p.end_date, p.description);
    const id = Number(result.lastInsertRowid);
    if (p.depends_on) setDependencies(db, id, p.depends_on);
    return id;
  });
}

export function updateProject(db: Db, id: number, raw: unknown): void {
  if (!getProject(db, id)) throw new NotFoundError(`Projektet finns inte`);
  const p = checkedInput(db, id, raw);
  const outside = allocationsOutside(id, p, loadAllocations(db));
  if (outside.length > 0) {
    const weeks = [...new Set(outside.map((a) => a.week))].sort();
    throw new ValidationError(
      `${outside.length} allokering${outside.length > 1 ? 'ar' : ''} ligger utanför den nya perioden ` +
        `(vecka ${weeks[0]}${weeks.length > 1 ? ` – ${weeks[weeks.length - 1]}` : ''}). Ta bort dem först eller välj en längre period.`,
      { end_date: 'Perioden täcker inte alla allokeringar' },
    );
  }
  inTransaction(db, () => {
    db.prepare('UPDATE project SET name = ?, status = ?, start_date = ?, end_date = ?, description = ? WHERE id = ?').run(
      p.name,
      p.status,
      p.start_date,
      p.end_date,
      p.description,
      id,
    );
    if (p.depends_on) setDependencies(db, id, p.depends_on);
  });
}

/** Tar bort projektet och alla dess allokeringar. */
export function deleteProject(db: Db, id: number): void {
  const result = db.prepare('DELETE FROM project WHERE id = ?').run(id);
  if (result.changes === 0) throw new NotFoundError('Projektet finns inte');
}

// --- Konsulter ---

function checkedConsultant(raw: unknown): ConsultantInput {
  const input = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const errors = validateConsultant(input);
  if (Object.keys(errors).length > 0) throw new ValidationError('Konsulten har ogiltiga fält', errors);
  return normalizeConsultant(input as unknown as ConsultantInput);
}

export function createConsultant(db: Db, raw: unknown): number {
  const c = checkedConsultant(raw);
  const result = db
    .prepare('INSERT INTO consultant (name, role, skills, capacity_pct) VALUES (?, ?, ?, ?)')
    .run(c.name, c.role, JSON.stringify(c.skills ?? []), c.capacity_pct);
  return Number(result.lastInsertRowid);
}

/** Ändrar konsulten. Allokeringarna ligger kvar även om kapaciteten sänks; matrisen visar då överbeläggning. */
export function updateConsultant(db: Db, id: number, raw: unknown): void {
  if (!db.prepare('SELECT 1 FROM consultant WHERE id = ?').get(id)) throw new NotFoundError('Konsulten finns inte');
  const c = checkedConsultant(raw);
  db.prepare('UPDATE consultant SET name = ?, role = ?, skills = ?, capacity_pct = ? WHERE id = ?').run(
    c.name,
    c.role,
    JSON.stringify(c.skills ?? []),
    c.capacity_pct,
    id,
  );
}

/** Tar bort konsulten och alla dess allokeringar. */
export function deleteConsultant(db: Db, id: number): void {
  const result = db.prepare('DELETE FROM consultant WHERE id = ?').run(id);
  if (result.changes === 0) throw new NotFoundError('Konsulten finns inte');
}
