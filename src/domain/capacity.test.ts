import { describe, expect, it } from 'vitest';
import { benchList, buildMatrix, cellStatus, indexProjects, summarizeCell } from './capacity.ts';
import type { Allocation, Consultant, Project } from './types.ts';

const project = (id: number, name: string, status: Project['status']): Project => ({
  id, name, status, start_date: '2026-01-01', end_date: '2028-12-31', description: null,
});
const confirmed = project(1, 'Bekräftat', 'confirmed');
const planned = project(2, 'Preliminärt', 'planned');
const byId = indexProjects([confirmed, planned]);

const consultant = (id: number, capacity_pct = 100, name = `K${id}`): Consultant => ({
  id, name, role: 'Utvecklare', skills: [], capacity_pct,
});

let nextId = 1;
const alloc = (consultant_id: number, project_id: number, week: string, allocation_pct: number): Allocation => ({
  id: nextId++, consultant_id, project_id, week, allocation_pct,
});

describe('cellStatus', () => {
  it.each([
    // capacity, committed, planned, förväntat
    [100, 0, 0, 'FREE'],
    [100, 50, 40, 'FREE'],
    [100, 100, 0, 'FULL'],
    [100, 40, 60, 'FULL'],
    [100, 0, 100, 'FULL'],
    [100, 60, 60, 'RISK'],
    [100, 100, 10, 'RISK'],
    [100, 0, 120, 'RISK'],
    [100, 110, 0, 'OVERBOOKED'],
    [100, 110, 50, 'OVERBOOKED'],
    [80, 80, 0, 'FULL'],
    [80, 90, 0, 'OVERBOOKED'],
    [80, 60, 30, 'RISK'],
    [0, 0, 0, 'FULL'],
    [0, 10, 0, 'OVERBOOKED'],
  ] as const)('kap %i, committed %i, planned %i ger %s', (cap, com, pl, expected) => {
    expect(cellStatus(cap, com, pl)).toBe(expected);
  });
});

describe('summarizeCell', () => {
  it('delar upp på projektets status och summerar flera projekt', () => {
    const extra = project(3, 'Bekräftat 2', 'confirmed');
    const ids = indexProjects([confirmed, planned, extra]);
    const rows = [alloc(1, 1, '2027-01', 50), alloc(1, 3, '2027-01', 30), alloc(1, 2, '2027-01', 40)];
    expect(summarizeCell(consultant(1), '2027-01', rows, ids)).toEqual({
      consultant_id: 1, week: '2027-01', capacity: 100, committed: 80, planned: 40, free: 0, status: 'RISK',
    });
  });

  it('ignorerar andra konsulter och veckor', () => {
    const rows = [alloc(2, 1, '2027-01', 100), alloc(1, 1, '2027-02', 100), alloc(1, 1, '2027-01', 30)];
    const cell = summarizeCell(consultant(1), '2027-01', rows, byId);
    expect(cell).toMatchObject({ committed: 30, planned: 0, free: 70, status: 'FREE' });
  });

  it('ger tom cell utan allokeringar', () => {
    expect(summarizeCell(consultant(1, 80), '2027-01', [], byId)).toMatchObject({
      capacity: 80, committed: 0, planned: 0, free: 80, status: 'FREE',
    });
  });

  it('räknar free mot konsultens kapacitet och aldrig under 0', () => {
    expect(summarizeCell(consultant(1, 60), '2027-01', [alloc(1, 1, '2027-01', 40)], byId).free).toBe(20);
    expect(summarizeCell(consultant(1, 60), '2027-01', [alloc(1, 1, '2027-01', 90)], byId).free).toBe(0);
  });

  it('kastar fel för okänt projekt', () => {
    expect(() => summarizeCell(consultant(1), '2027-01', [alloc(1, 99, '2027-01', 10)], byId)).toThrow(/okänt projekt 99/);
  });

  it('flyttar planerat till committed när projektet bekräftas', () => {
    const rows = [alloc(1, 2, '2027-01', 60), alloc(1, 1, '2027-01', 60)];
    expect(summarizeCell(consultant(1), '2027-01', rows, byId).status).toBe('RISK');
    const nowConfirmed = indexProjects([confirmed, { ...planned, status: 'confirmed' }]);
    expect(summarizeCell(consultant(1), '2027-01', rows, nowConfirmed).status).toBe('OVERBOOKED');
  });
});

describe('buildMatrix', () => {
  it('ger en rad per konsult och en cell per vecka i given ordning', () => {
    const data = {
      consultants: [consultant(2), consultant(1)],
      projects: [confirmed, planned],
      allocations: [alloc(1, 1, '2027-02', 100)],
    };
    const matrix = buildMatrix(data, ['2027-01', '2027-02']);
    expect(matrix.map((r) => r.consultant.id)).toEqual([2, 1]);
    expect(matrix[1]!.cells.map((c) => [c.week, c.status])).toEqual([['2027-01', 'FREE'], ['2027-02', 'FULL']]);
    expect(matrix[0]!.cells.every((c) => c.status === 'FREE')).toBe(true);
  });
});

describe('benchList', () => {
  const data = {
    consultants: [consultant(1, 100, 'Örjan'), consultant(2, 100, 'Bea'), consultant(3, 100, 'Adam'), consultant(4, 50, 'Cecilia')],
    projects: [confirmed, planned],
    allocations: [
      alloc(2, 1, '2027-01', 100),
      alloc(2, 2, '2027-02', 50),
      alloc(3, 1, '2027-05', 100), // utanför fönstret
      alloc(4, 1, '2027-01', 80), // överbelagd, free 0
    ],
  };

  it('sorterar på summerad free över 4 veckor, sedan namn', () => {
    const bench = benchList(data, '2027-01');
    expect(bench.map((b) => [b.consultant.name, b.freeTotal])).toEqual([
      ['Adam', 400], ['Örjan', 400], ['Bea', 250], ['Cecilia', 150],
    ]);
    expect(bench[0]!.cells.map((c) => c.week)).toEqual(['2027-01', '2027-02', '2027-03', '2027-04']);
  });

  it('tar med veckor efter fönstret när antalet ändras', () => {
    const adam = benchList(data, '2027-01', 5).find((b) => b.consultant.name === 'Adam')!;
    expect(adam.freeTotal).toBe(400);
  });

  it('går över årsskiftet', () => {
    expect(benchList(data, '2026-52')[0]!.cells.map((c) => c.week)).toEqual(['2026-52', '2026-53', '2027-01', '2027-02']);
  });
});
