import { describe, expect, it } from 'vitest';
import {
  allocationsOutside,
  isWeekInProject,
  normalizeProject,
  projectAllocationView,
  projectPhase,
  projectsForWeek,
  projectStats,
  projectWeeks,
  validateProject,
} from './projects.ts';
import type { Allocation, Consultant, Project } from './types.ts';

const valid = { name: 'Portal', status: 'confirmed', start_date: '2027-01-04', end_date: '2027-03-31', description: null };
const project = (over: Partial<Project> = {}): Project => ({ id: 1, ...valid, status: 'confirmed', ...over });

let nextId = 1;
const alloc = (consultant_id: number, project_id: number, week: string, allocation_pct = 50): Allocation => ({
  id: nextId++, consultant_id, project_id, week, allocation_pct,
});
const consultant = (id: number, name: string): Consultant => ({ id, name, role: 'Utvecklare', skills: [], capacity_pct: 100 });

describe('validateProject', () => {
  it('godtar ett giltigt projekt, med eller utan beskrivning', () => {
    expect(validateProject(valid)).toEqual({});
    expect(validateProject({ ...valid, description: 'Text' })).toEqual({});
    expect(validateProject({ ...valid, end_date: valid.start_date })).toEqual({});
  });

  it('kräver namn, status och datum', () => {
    expect(validateProject({})).toEqual({
      name: 'Ange ett namn',
      status: 'Välj Preliminärt eller Bekräftat',
      start_date: 'Ange startdatum',
      end_date: 'Ange slutdatum',
    });
    expect(validateProject({ ...valid, name: '   ' }).name).toBe('Ange ett namn');
    expect(validateProject({ ...valid, name: 'x'.repeat(101) }).name).toMatch(/Högst 100/);
  });

  it('avvisar ogiltiga datum och slutdatum före startdatum', () => {
    expect(validateProject({ ...valid, start_date: '2027-02-30' }).start_date).toBe('Ogiltigt datum');
    expect(validateProject({ ...valid, end_date: '2027-01-03' }).end_date).toBe('Slutdatum kan inte vara före startdatum');
  });

  it('avvisar för lång beskrivning', () => {
    expect(validateProject({ ...valid, description: 'x'.repeat(2001) }).description).toMatch(/Högst 2000/);
  });
});

describe('normalizeProject', () => {
  it('trimmar namn och gör tom beskrivning till null', () => {
    const n = normalizeProject({ ...project(), name: '  Portal  ', description: '   ' });
    expect(n.name).toBe('Portal');
    expect(n.description).toBeNull();
    expect(normalizeProject({ ...project(), description: ' Text ' }).description).toBe('Text');
  });
});

describe('projectPhase', () => {
  it('ger Planerat, Pågående och Avslutat med inkluderande gränser', () => {
    const p = project();
    expect(projectPhase(p, '2027-01-03')).toBe('UPCOMING');
    expect(projectPhase(p, '2027-01-04')).toBe('ONGOING');
    expect(projectPhase(p, '2027-03-31')).toBe('ONGOING');
    expect(projectPhase(p, '2027-04-01')).toBe('ENDED');
  });
});

describe('isWeekInProject / projectWeeks', () => {
  it('räknar en vecka som delvis överlappar perioden', () => {
    const p = project({ start_date: '2027-01-07', end_date: '2027-01-12' }); // torsdag v1 – tisdag v2
    expect(isWeekInProject(p, '2026-53')).toBe(false);
    expect(isWeekInProject(p, '2027-01')).toBe(true);
    expect(isWeekInProject(p, '2027-02')).toBe(true);
    expect(isWeekInProject(p, '2027-03')).toBe(false);
    expect(projectWeeks(p)).toEqual(['2027-01', '2027-02']);
  });
});

describe('allocationsOutside', () => {
  it('hittar projektets allokeringar utanför en ny period', () => {
    const rows = [alloc(1, 1, '2027-01'), alloc(1, 1, '2027-05'), alloc(1, 2, '2027-09')];
    const outside = allocationsOutside(1, { start_date: '2027-01-04', end_date: '2027-01-31' }, rows);
    expect(outside.map((a) => a.week)).toEqual(['2027-05']);
  });
});

describe('projectStats', () => {
  it('räknar olika konsulter och allokeringar', () => {
    const rows = [alloc(1, 1, '2027-01'), alloc(1, 1, '2027-02'), alloc(2, 1, '2027-01'), alloc(3, 2, '2027-01')];
    expect(projectStats(1, rows)).toEqual({ consultantCount: 2, allocationCount: 3 });
    expect(projectStats(9, rows)).toEqual({ consultantCount: 0, allocationCount: 0 });
  });
});

describe('projectsForWeek', () => {
  it('ger projekt som pågår veckan, sorterade på namn', () => {
    const list = [
      project({ id: 1, name: 'Ö-projekt' }),
      project({ id: 2, name: 'Avslutat', start_date: '2026-01-01', end_date: '2026-06-30' }),
      project({ id: 3, name: 'Analys' }),
    ];
    expect(projectsForWeek(list, '2027-02').map((p) => p.name)).toEqual(['Analys', 'Ö-projekt']);
  });
});

describe('projectAllocationView', () => {
  const p = project({ start_date: '2027-01-04', end_date: '2027-01-24' }); // v1–v3
  const consultants = [consultant(1, 'Bea'), consultant(2, 'Adam'), consultant(3, 'Cecilia')];

  it('ger konsult x vecka för projektets period med summor', () => {
    const rows = [alloc(1, 1, '2027-01', 50), alloc(1, 1, '2027-02', 50), alloc(2, 1, '2027-02', 100), alloc(3, 2, '2027-02', 100)];
    const view = projectAllocationView(p, consultants, rows);
    expect(view.weeks).toEqual(['2027-01', '2027-02', '2027-03']);
    expect(view.rows.map((r) => [r.consultant.name, r.pct, r.total])).toEqual([
      ['Adam', [0, 100, 0], 100],
      ['Bea', [50, 50, 0], 100],
    ]);
    expect(view.weekTotals).toEqual([50, 150, 0]);
  });

  it('tar med tillagda konsulter utan allokering', () => {
    const view = projectAllocationView(p, consultants, [], [3]);
    expect(view.rows.map((r) => [r.consultant.name, r.total])).toEqual([['Cecilia', 0]]);
  });

  it('vidgar perioden så att allokeringar utanför syns', () => {
    const view = projectAllocationView(p, consultants, [alloc(1, 1, '2027-05', 20)]);
    expect(view.weeks).toEqual(['2027-01', '2027-02', '2027-03', '2027-04', '2027-05']);
  });
});
