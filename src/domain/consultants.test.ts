import { describe, expect, it } from 'vitest';
import { consultantStats, weeksOverCapacity, normalizeConsultant, parseSkills, validateConsultant } from './consultants.ts';

const ok = { name: 'Kim', role: 'Utvecklare', skills: ['React'], capacity_pct: 80 };

describe('validateConsultant', () => {
  it('godkänner giltig indata, även 0 % och 100 %', () => {
    expect(validateConsultant(ok)).toEqual({});
    expect(validateConsultant({ ...ok, capacity_pct: 0 })).toEqual({});
    expect(validateConsultant({ ...ok, capacity_pct: 100, skills: undefined })).toEqual({});
  });

  it('kräver namn, roll och tillgänglig tid som heltal 0–100', () => {
    expect(Object.keys(validateConsultant({}))).toEqual(['name', 'role', 'capacity_pct']);
    expect(validateConsultant({ ...ok, name: 'x'.repeat(101) }).name).toMatch(/100/);
    expect(validateConsultant({ ...ok, capacity_pct: -1 }).capacity_pct).toBeTruthy();
    expect(validateConsultant({ ...ok, capacity_pct: 50.5 }).capacity_pct).toBeTruthy();
    expect(validateConsultant({ ...ok, capacity_pct: '80' }).capacity_pct).toBeTruthy();
  });

  it('kräver skills som lista med text', () => {
    expect(validateConsultant({ ...ok, skills: [1] }).skills).toBeTruthy();
    expect(validateConsultant({ ...ok, skills: ['x'.repeat(51)] }).skills).toBeTruthy();
  });
});

describe('normalisering', () => {
  it('trimmar och tar bort tomma och dubbletter i skills', () => {
    expect(parseSkills(' React, typescript ,, react,TypeScript ')).toEqual(['React', 'typescript']);
    expect(normalizeConsultant({ name: ' Kim ', role: ' PM ', capacity_pct: 60 })).toEqual({
      name: 'Kim',
      role: 'PM',
      skills: [],
      capacity_pct: 60,
    });
  });
});

describe('consultantStats', () => {
  it('räknar allokeringar och olika projekt', () => {
    const a = (consultant_id: number, project_id: number, week: string) => ({ id: 0, consultant_id, project_id, week, allocation_pct: 50 });
    expect(consultantStats(1, [a(1, 1, '2027-01'), a(1, 1, '2027-02'), a(1, 2, '2027-01'), a(2, 3, '2027-01')])).toEqual({
      allocationCount: 3,
      projectCount: 2,
    });
  });
});

describe('weeksOverCapacity', () => {
  const projects = [
    { id: 1, name: 'A', status: 'confirmed' as const, start_date: '2027-01-04', end_date: '2027-12-31', description: null },
    { id: 2, name: 'B', status: 'planned' as const, start_date: '2027-01-04', end_date: '2027-12-31', description: null },
  ];
  const a = (project_id: number, week: string, allocation_pct: number) => ({ id: 0, consultant_id: 1, project_id, week, allocation_pct });
  const allocations = [a(1, '2027-02', 60), a(1, '2027-01', 80), a(2, '2027-01', 20), a(2, '2027-03', 50)];

  it('ger tomma listor när allt ryms', () => {
    expect(weeksOverCapacity({ id: 1 }, 100, projects, allocations)).toEqual({ OVERBOOKED: [], RISK: [] });
  });

  it('räknar mot den nya kapaciteten', () => {
    expect(weeksOverCapacity({ id: 1 }, 70, projects, allocations)).toEqual({ OVERBOOKED: ['2027-01'], RISK: [] });
    expect(weeksOverCapacity({ id: 1 }, 40, projects, allocations)).toEqual({
      OVERBOOKED: ['2027-01', '2027-02'],
      RISK: ['2027-03'],
    });
  });
});
