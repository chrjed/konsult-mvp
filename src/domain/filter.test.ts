import { describe, expect, it } from 'vitest';
import { defaultStartWeek, filterConsultants, listRoles, listSkills } from './filter.ts';
import type { Consultant } from './types.ts';

const c = (id: number, role: string, skills: string[]): Consultant => ({ id, name: `K${id}`, role, skills, capacity_pct: 100 });
const all = [c(1, 'Utvecklare', ['React', 'Java']), c(2, 'Arkitekt', ['Azure', 'Java']), c(3, 'Utvecklare', ['Python'])];

describe('filterConsultants', () => {
  it('filtrerar på roll, skill och båda', () => {
    expect(filterConsultants(all, {}).map((x) => x.id)).toEqual([1, 2, 3]);
    expect(filterConsultants(all, { role: 'Utvecklare' }).map((x) => x.id)).toEqual([1, 3]);
    expect(filterConsultants(all, { skill: 'Java' }).map((x) => x.id)).toEqual([1, 2]);
    expect(filterConsultants(all, { role: 'Utvecklare', skill: 'Java' }).map((x) => x.id)).toEqual([1]);
    expect(filterConsultants(all, { role: '', skill: '' })).toHaveLength(3);
  });
});

describe('listRoles / listSkills', () => {
  it('ger unika, sorterade värden', () => {
    expect(listRoles(all)).toEqual(['Arkitekt', 'Utvecklare']);
    expect(listSkills(all)).toEqual(['Azure', 'Java', 'Python', 'React']);
  });
});

describe('defaultStartWeek', () => {
  const a = (week: string) => ({ id: 1, consultant_id: 1, assignment_id: 1, week, allocation_pct: 10 });
  it('hoppar fram till första veckan med data om den ligger i framtiden', () => {
    expect(defaultStartWeek('2026-51', [a('2027-03'), a('2027-01')])).toBe('2027-01');
  });
  it('använder aktuell vecka annars', () => {
    expect(defaultStartWeek('2027-05', [a('2027-01')])).toBe('2027-05');
    expect(defaultStartWeek('2027-05', [])).toBe('2027-05');
  });
});
