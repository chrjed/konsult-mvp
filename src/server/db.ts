// Tunt datalager ovanpå SQLite. Ingen affärslogik här.
import { existsSync, mkdirSync, readFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { fileURLToPath } from 'node:url';
import type { Allocation, Assignment, Consultant } from '../domain/types.ts';
import { isValidWeek } from '../domain/week.ts';

const sqlFile = (name: string) =>
  readFileSync(fileURLToPath(new URL(`../../db/${name}`, import.meta.url)), 'utf8');

export type Db = DatabaseSync;

/** Öppnar databasen. En ny databas (eller ':memory:') får schema och seed-data. */
export function openDb(path: string): Db {
  const isNew = path === ':memory:' || !existsSync(path);
  if (path !== ':memory:') mkdirSync(dirname(path), { recursive: true });
  const db = new DatabaseSync(path);
  db.exec('PRAGMA foreign_keys = ON');
  if (isNew) reseed(db);
  return db;
}

export function reseed(db: Db): void {
  db.exec(sqlFile('schema.sql'));
  db.exec(sqlFile('seed.sql'));
}

export interface AllData {
  consultants: Consultant[];
  assignments: Assignment[];
  allocations: Allocation[];
}

export function loadAll(db: Db): AllData {
  const consultants = (
    db.prepare('SELECT id, name, role, skills, capacity_pct FROM consultant ORDER BY name').all() as unknown as (Omit<
      Consultant,
      'skills'
    > & { skills: string })[]
  ).map((c) => ({ ...c, skills: JSON.parse(c.skills) as string[] }));
  const assignments = db.prepare('SELECT id, name, status FROM assignment ORDER BY name').all() as unknown as Assignment[];
  const allocations = db
    .prepare('SELECT id, consultant_id, assignment_id, week, allocation_pct FROM allocation ORDER BY week, id')
    .all() as unknown as Allocation[];
  return { consultants, assignments, allocations };
}

export interface AllocationInput {
  consultant_id: number;
  assignment_id: number;
  week: string;
  allocation_pct: number;
}

export class ValidationError extends Error {}

/** Sätter allokeringen för (konsult, uppdrag, vecka). 0 % tar bort raden. */
export function setAllocation(db: Db, input: AllocationInput): void {
  const { consultant_id, assignment_id, week, allocation_pct } = input;
  if (!Number.isInteger(consultant_id) || !Number.isInteger(assignment_id)) {
    throw new ValidationError('consultant_id och assignment_id måste vara heltal');
  }
  if (typeof week !== 'string' || !isValidWeek(week)) throw new ValidationError(`Ogiltig vecka: ${String(week)}`);
  if (!Number.isInteger(allocation_pct) || allocation_pct < 0 || allocation_pct > 100) {
    throw new ValidationError('allocation_pct måste vara ett heltal 0–100');
  }
  if (!db.prepare('SELECT 1 FROM consultant WHERE id = ?').get(consultant_id)) {
    throw new ValidationError(`Okänd konsult ${consultant_id}`);
  }
  if (!db.prepare('SELECT 1 FROM assignment WHERE id = ?').get(assignment_id)) {
    throw new ValidationError(`Okänt uppdrag ${assignment_id}`);
  }
  if (allocation_pct === 0) {
    db.prepare('DELETE FROM allocation WHERE consultant_id = ? AND assignment_id = ? AND week = ?').run(
      consultant_id,
      assignment_id,
      week,
    );
  } else {
    db.prepare(
      `INSERT INTO allocation (consultant_id, assignment_id, week, allocation_pct) VALUES (?, ?, ?, ?)
       ON CONFLICT (consultant_id, assignment_id, week) DO UPDATE SET allocation_pct = excluded.allocation_pct`,
    ).run(consultant_id, assignment_id, week, allocation_pct);
  }
}
