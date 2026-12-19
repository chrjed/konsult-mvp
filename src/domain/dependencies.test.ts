import { describe, expect, it } from 'vitest';
import {
  cycleVia,
  dependencyConflicts,
  dependencyError,
  dependencyLinks,
  dependsOn,
  linkedProjectIds,
  startsBeforeDone,
} from './dependencies.ts';
import type { Project } from './types.ts';

const p = (id: number, start: string, end: string, depends_on?: number[]): Project => ({
  id, name: `P${id}`, status: 'confirmed', start_date: start, end_date: end, description: null, depends_on,
});

// P1 → P2 → P3 (P2 beror på P1, P3 beror på P2). P4 fristående. P5 saknar fältet (äldre data).
const projects = [
  p(1, '2027-01-01', '2027-01-31'),
  p(2, '2027-02-01', '2027-02-28', [1]),
  p(3, '2027-02-15', '2027-03-31', [2]),
  p(4, '2027-01-01', '2027-12-31', []),
  p(5, '2027-01-01', '2027-12-31'),
];

describe('dependsOn', () => {
  it('ger tom lista om fältet saknas', () => {
    expect(dependsOn(projects[4]!)).toEqual([]);
    expect(dependsOn(projects[1]!)).toEqual([1]);
  });
});

describe('cycleVia', () => {
  it('hittar en cirkel genom flera led', () => {
    expect(cycleVia(1, 3, projects)).toEqual([1, 3, 2, 1]);
    expect(cycleVia(1, 2, projects)).toEqual([1, 2, 1]);
  });
  it('ger null när ingen cirkel uppstår', () => {
    expect(cycleVia(3, 1, projects)).toBeNull();
    expect(cycleVia(4, 3, projects)).toBeNull();
    expect(cycleVia(null, 3, projects)).toBeNull();
  });
  it('räknar sig själv som en cirkel', () => {
    expect(cycleVia(2, 2, projects)).toEqual([2, 2]);
  });
});

describe('dependencyError', () => {
  it('godtar giltiga och saknade beroenden', () => {
    expect(dependencyError(3, [1, 2], projects)).toBeNull();
    expect(dependencyError(3, undefined, projects)).toBeNull();
    expect(dependencyError(null, [3], projects)).toBeNull();
    expect(dependencyError(5, [], projects)).toBeNull();
  });
  it('avvisar sig själv, okända projekt och fel format', () => {
    expect(dependencyError(2, [2], projects)).toMatch(/sig självt/);
    expect(dependencyError(2, [99], projects)).toMatch(/Okänt projekt 99/);
    expect(dependencyError(2, ['1'], projects)).toMatch(/lista/);
    expect(dependencyError(2, 1, projects)).toMatch(/lista/);
  });
  it('avvisar cirklar och visar kedjan med namn', () => {
    expect(dependencyError(1, [3], projects)).toBe('Cirkulärt beroende: P1 → P3 → P2 → P1');
  });
  it('bortser från projektets gamla beroenden när en ny lista prövas', () => {
    // P2 byter från P1 till P4: ingen cirkel, även om P1 skulle få bero på P2 sedan.
    expect(dependencyError(2, [4], projects)).toBeNull();
  });
});

describe('krockar', () => {
  it('räknar start samma dag som beroendets slut som krock', () => {
    expect(startsBeforeDone({ start_date: '2027-02-01' }, { end_date: '2027-01-31' })).toBe(false);
    expect(startsBeforeDone({ start_date: '2027-01-31' }, { end_date: '2027-01-31' })).toBe(true);
    expect(startsBeforeDone({ start_date: '2027-01-15' }, { end_date: '2027-01-31' })).toBe(true);
  });
  it('dependencyLinks markerar krockar och hoppar över okända projekt', () => {
    const list = [...projects, p(6, '2027-01-01', '2027-01-02', [99])];
    expect(dependencyLinks(list)).toEqual([
      { fromId: 1, toId: 2, conflict: false },
      { fromId: 2, toId: 3, conflict: true },
    ]);
  });
  it('dependencyConflicts ger beroendena som krockar', () => {
    expect(dependencyConflicts(projects[2]!, projects).map((x) => x.id)).toEqual([2]);
    expect(dependencyConflicts(projects[1]!, projects)).toEqual([]);
  });
  it('linkedProjectIds tar med beroenden åt båda hållen', () => {
    expect([...linkedProjectIds(2, dependencyLinks(projects))].sort()).toEqual([1, 2, 3]);
    expect([...linkedProjectIds(4, dependencyLinks(projects))]).toEqual([4]);
  });
});
