// Filter och listor för UI. Rena funktioner.
import type { Allocation, Consultant, IsoWeek } from './types.ts';
import { compareWeeks } from './week.ts';

export interface ConsultantFilter {
  /** Tom sträng eller undefined betyder "alla". */
  role?: string;
  skill?: string;
}

export function filterConsultants(consultants: readonly Consultant[], filter: ConsultantFilter): Consultant[] {
  return consultants.filter(
    (c) => (!filter.role || c.role === filter.role) && (!filter.skill || c.skills.includes(filter.skill)),
  );
}

const sortSv = (values: Iterable<string>) => [...new Set(values)].sort((a, b) => a.localeCompare(b, 'sv'));

export function listRoles(consultants: readonly Consultant[]): string[] {
  return sortSv(consultants.map((c) => c.role));
}

export function listSkills(consultants: readonly Consultant[]): string[] {
  return sortSv(consultants.flatMap((c) => c.skills));
}

/**
 * Startvecka för matrisen: aktuell vecka, men om all data ligger i framtiden
 * hoppar vi fram till första veckan med allokeringar.
 */
export function defaultStartWeek(currentWeek: IsoWeek, allocations: readonly Allocation[]): IsoWeek {
  if (allocations.length === 0) return currentWeek;
  const first = allocations.reduce((min, a) => (compareWeeks(a.week, min) < 0 ? a.week : min), allocations[0]!.week);
  return compareWeeks(first, currentWeek) > 0 ? first : currentWeek;
}
