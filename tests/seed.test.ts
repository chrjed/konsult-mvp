// Facit: seed-datan i db/seed.sql ska ge exakt den statusmatris som står i CLAUDE.md.
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { benchList, buildMatrix } from '../src/domain/capacity.ts';
import type { Allocation, Assignment, Consultant } from '../src/domain/types.ts';
import { weekRange } from '../src/domain/week.ts';

const sql = (name: string) => readFileSync(fileURLToPath(new URL(`../db/${name}`, import.meta.url)), 'utf8');

function loadSeed() {
  const db = new DatabaseSync(':memory:');
  db.exec(sql('schema.sql'));
  db.exec(sql('seed.sql'));
  const consultants = (db.prepare('SELECT * FROM consultant ORDER BY id').all() as unknown as (Omit<Consultant, 'skills'> & { skills: string })[])
    .map((c) => ({ ...c, skills: JSON.parse(c.skills) as string[] }));
  const assignments = db.prepare('SELECT * FROM assignment ORDER BY id').all() as unknown as Assignment[];
  const allocations = db.prepare('SELECT * FROM allocation ORDER BY id').all() as unknown as Allocation[];
  db.close();
  return { consultants, assignments, allocations };
}

const EXPECTED: Record<string, string> = {
  'Anna Lindqvist': '. . O O . . . . . . . .',
  'Erik Johansson': 'F F F F F F F F . . . .',
  'Sara Nilsson':   'R R R R R R R R . . . .',
  'Johan Berg':     '. . . . . . . . . . . .',
  'Maria Svensson': 'F F F F R R O F F F F F',
  'Ahmed Karimi':   'F F F F F F F F R R F F',
  'Lina Ek':        'F F F F F F F F F R R F',
  'Oskar Holm':     'F F F F R R R R O O . .',
  'Fatima Ali':     '. . . . . . . . . . . .',
  'Nils Ström':     '. . . . F F R R F F F F',
};
const CODE = { FREE: '.', FULL: 'F', RISK: 'R', OVERBOOKED: 'O' } as const;

describe('seed-data', () => {
  const data = loadSeed();

  it('har rätt omfång', () => {
    expect(data.consultants).toHaveLength(10);
    expect(data.assignments).toHaveLength(5);
    expect(data.allocations).toHaveLength(140);
  });

  it('ger statusmatrisen i CLAUDE.md', () => {
    const matrix = buildMatrix(data, weekRange('2027-01', 12));
    const actual = Object.fromEntries(
      matrix.map((r) => [r.consultant.name, r.cells.map((c) => CODE[c.status]).join(' ')]),
    );
    expect(actual).toEqual(EXPECTED);
  });

  it('ger bänkvyn i CLAUDE.md för 2027-01..04', () => {
    const top = benchList(data, '2027-01').slice(0, 4).map((b) => [b.consultant.name, b.freeTotal]);
    expect(top).toEqual([['Fatima Ali', 400], ['Nils Ström', 400], ['Johan Berg', 200], ['Anna Lindqvist', 40]]);
  });
});
