// Konsulter: validering och normalisering av indata. Rena funktioner.
import { indexProjects, summarizeCell } from './capacity.ts';
import type { Allocation, CellStatus, Consultant, ConsultantInput, IsoWeek, Project } from './types.ts';

export const CONSULTANT_NAME_MAX = 100;
export const ROLE_MAX = 100;
export const SKILL_MAX = 50;
export const SKILLS_MAX = 30;

/** Fältfel per fält, tomt objekt om allt är giltigt. Meddelandena visas i UI. */
export type ConsultantErrors = Partial<Record<keyof ConsultantInput, string>>;

export function validateConsultant(input: Partial<Record<keyof ConsultantInput, unknown>>): ConsultantErrors {
  const errors: ConsultantErrors = {};
  const name = typeof input.name === 'string' ? input.name.trim() : '';
  if (!name) errors.name = 'Ange ett namn';
  else if (name.length > CONSULTANT_NAME_MAX) errors.name = `Högst ${CONSULTANT_NAME_MAX} tecken`;

  const role = typeof input.role === 'string' ? input.role.trim() : '';
  if (!role) errors.role = 'Ange en roll';
  else if (role.length > ROLE_MAX) errors.role = `Högst ${ROLE_MAX} tecken`;

  if (input.skills != null) {
    if (!Array.isArray(input.skills) || input.skills.some((s) => typeof s !== 'string')) {
      errors.skills = 'Skills måste vara en lista med text';
    } else {
      const skills = normalizeSkills(input.skills as string[]);
      if (skills.some((s) => s.length > SKILL_MAX)) errors.skills = `En skill får vara högst ${SKILL_MAX} tecken`;
      else if (skills.length > SKILLS_MAX) errors.skills = `Högst ${SKILLS_MAX} skills`;
    }
  }

  const cap = input.capacity_pct;
  if (typeof cap !== 'number' || !Number.isInteger(cap) || cap < 0 || cap > 100) {
    errors.capacity_pct = 'Ange ett heltal 0–100';
  }
  return errors;
}

/** Trimmar, tar bort tomma och dubbletter (skiftlägesokänsligt, första stavningen vinner). */
export function normalizeSkills(skills: readonly string[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of skills) {
    const s = raw.trim();
    const key = s.toLocaleLowerCase('sv');
    if (!s || seen.has(key)) continue;
    seen.add(key);
    out.push(s);
  }
  return out;
}

/** Skills skrivna som kommaseparerad text, t.ex. "React, TypeScript". */
export const parseSkills = (text: string): string[] => normalizeSkills(text.split(','));

/** Trimmar namn och roll och städar skills. Anropas efter validateConsultant. */
export function normalizeConsultant(input: ConsultantInput): ConsultantInput {
  return {
    name: input.name.trim(),
    role: input.role.trim(),
    skills: normalizeSkills(input.skills ?? []),
    capacity_pct: input.capacity_pct,
  };
}

export interface ConsultantStats {
  /** Antal allokeringsrader för konsulten. */
  allocationCount: number;
  /** Antal olika projekt konsulten är allokerad på. */
  projectCount: number;
}

export function consultantStats(consultantId: number, allocations: readonly Allocation[]): ConsultantStats {
  const own = allocations.filter((a) => a.consultant_id === consultantId);
  return { allocationCount: own.length, projectCount: new Set(own.map((a) => a.project_id)).size };
}


/**
 * Veckor där konsulten har allokeringar och blir överbelagd eller hamnar i risk med en viss kapacitet.
 * Används för att varna innan kapaciteten sänks. Sorterade.
 */
export function weeksOverCapacity(
  consultant: Pick<Consultant, 'id'>,
  capacity: number,
  projects: readonly Project[],
  allocations: readonly Allocation[],
): Record<Extract<CellStatus, 'OVERBOOKED' | 'RISK'>, IsoWeek[]> {
  const byId = indexProjects(projects);
  const c: Consultant = { id: consultant.id, name: '', role: '', skills: [], capacity_pct: capacity };
  const weeks = [...new Set(allocations.filter((a) => a.consultant_id === consultant.id).map((a) => a.week))].sort();
  const result = { OVERBOOKED: [] as IsoWeek[], RISK: [] as IsoWeek[] };
  for (const week of weeks) {
    const { status } = summarizeCell(c, week, allocations, byId);
    if (status === 'OVERBOOKED' || status === 'RISK') result[status].push(week);
  }
  return result;
}
