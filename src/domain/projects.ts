// Projekt: validering, fas utifrån datum och allokeringar per projekt. Rena funktioner.
import type {
  Allocation,
  Consultant,
  IsoDate,
  IsoWeek,
  Project,
  ProjectInput,
  ProjectPhase,
} from './types.ts';
import { normalizeDependencies } from './dependencies.ts';
import { compareWeeks, isValidDate, weekBounds, weekOfIsoDate, weeksBetween } from './week.ts';

export const NAME_MAX = 100;
export const DESCRIPTION_MAX = 2000;

/** Fältfel per fält, tomt objekt om allt är giltigt. Meddelandena visas i UI. */
export type ProjectErrors = Partial<Record<keyof ProjectInput, string>>;

export function validateProject(input: Partial<Record<keyof ProjectInput, unknown>>): ProjectErrors {
  const errors: ProjectErrors = {};
  const name = typeof input.name === 'string' ? input.name.trim() : '';
  if (!name) errors.name = 'Ange ett namn';
  else if (name.length > NAME_MAX) errors.name = `Högst ${NAME_MAX} tecken`;

  if (input.status !== 'planned' && input.status !== 'confirmed') errors.status = 'Välj Preliminärt eller Bekräftat';

  const start = typeof input.start_date === 'string' ? input.start_date : '';
  const end = typeof input.end_date === 'string' ? input.end_date : '';
  if (!start) errors.start_date = 'Ange startdatum';
  else if (!isValidDate(start)) errors.start_date = 'Ogiltigt datum';
  if (!end) errors.end_date = 'Ange slutdatum';
  else if (!isValidDate(end)) errors.end_date = 'Ogiltigt datum';
  if (!errors.start_date && !errors.end_date && end < start) errors.end_date = 'Slutdatum kan inte vara före startdatum';

  if (input.description != null && typeof input.description !== 'string') errors.description = 'Ogiltig beskrivning';
  else if (typeof input.description === 'string' && input.description.length > DESCRIPTION_MAX) {
    errors.description = `Högst ${DESCRIPTION_MAX} tecken`;
  }
  return errors;
}

/** Trimmar namn och gör tom beskrivning till null. Anropas efter validateProject. */
export function normalizeProject(input: ProjectInput): ProjectInput {
  const description = input.description?.trim() ?? '';
  const normalized = { ...input, name: input.name.trim(), description: description === '' ? null : description };
  if (input.depends_on) normalized.depends_on = normalizeDependencies(input.depends_on);
  return normalized;
}

/** Planerat (inte startat), Pågående eller Avslutat, räknat från `today`. */
export function projectPhase(project: Pick<Project, 'start_date' | 'end_date'>, today: IsoDate): ProjectPhase {
  if (today < project.start_date) return 'UPCOMING';
  if (today > project.end_date) return 'ENDED';
  return 'ONGOING';
}

/** Sant om någon dag i veckan ligger inom projektets period. */
export function isWeekInProject(project: Pick<Project, 'start_date' | 'end_date'>, week: IsoWeek): boolean {
  const { monday, sunday } = weekBounds(week);
  return monday <= project.end_date && sunday >= project.start_date;
}

/** Alla veckor som projektet berör, från startveckan till slutveckan. */
export function projectWeeks(project: Pick<Project, 'start_date' | 'end_date'>): IsoWeek[] {
  return weeksBetween(weekOfIsoDate(project.start_date), weekOfIsoDate(project.end_date));
}

/** Allokeringar på projektet som skulle hamna utanför en ny period. */
export function allocationsOutside(
  projectId: number,
  period: Pick<Project, 'start_date' | 'end_date'>,
  allocations: readonly Allocation[],
): Allocation[] {
  return allocations.filter((a) => a.project_id === projectId && !isWeekInProject(period, a.week));
}

export interface ProjectStats {
  /** Antal olika konsulter med minst en allokering på projektet. */
  consultantCount: number;
  allocationCount: number;
}

export function projectStats(projectId: number, allocations: readonly Allocation[]): ProjectStats {
  const mine = allocations.filter((a) => a.project_id === projectId);
  return { consultantCount: new Set(mine.map((a) => a.consultant_id)).size, allocationCount: mine.length };
}

/** Projekt som en konsult kan allokeras till en viss vecka: de vars period omfattar veckan. */
export function projectsForWeek(projects: readonly Project[], week: IsoWeek): Project[] {
  return projects.filter((p) => isWeekInProject(p, week)).sort((a, b) => a.name.localeCompare(b.name, 'sv'));
}

export interface ProjectAllocationRow {
  consultant: Consultant;
  /** allocation_pct per vecka på detta projekt, 0 om ingen allokering. Samma ordning som `weeks`. */
  pct: number[];
  total: number;
}

export interface ProjectAllocationView {
  weeks: IsoWeek[];
  rows: ProjectAllocationRow[];
  /** Summa procent per vecka över alla konsulter. */
  weekTotals: number[];
}

/**
 * Allokering utifrån projekt: konsult x vecka för ett projekts period.
 * Rader för konsulter med allokeringar, plus `extraConsultantIds` (tillagda i UI men ännu utan allokering).
 * Allokeringar utanför perioden tas med genom att perioden vidgas, så inget göms.
 */
export function projectAllocationView(
  project: Project,
  consultants: readonly Consultant[],
  allocations: readonly Allocation[],
  extraConsultantIds: readonly number[] = [],
): ProjectAllocationView {
  const mine = allocations.filter((a) => a.project_id === project.id);
  let first = weekOfIsoDate(project.start_date);
  let last = weekOfIsoDate(project.end_date);
  for (const a of mine) {
    if (compareWeeks(a.week, first) < 0) first = a.week;
    if (compareWeeks(a.week, last) > 0) last = a.week;
  }
  const weeks = weeksBetween(first, last);
  const index = new Map(weeks.map((w, i) => [w, i]));
  const ids = new Set([...mine.map((a) => a.consultant_id), ...extraConsultantIds]);
  const rows = consultants
    .filter((c) => ids.has(c.id))
    .map((consultant) => {
      const pct = weeks.map(() => 0);
      for (const a of mine) {
        if (a.consultant_id === consultant.id) pct[index.get(a.week)!] = a.allocation_pct;
      }
      return { consultant, pct, total: pct.reduce((s, v) => s + v, 0) };
    })
    .sort((a, b) => b.total - a.total || a.consultant.name.localeCompare(b.consultant.name, 'sv'));
  const weekTotals = weeks.map((_, i) => rows.reduce((s, r) => s + r.pct[i]!, 0));
  return { weeks, rows, weekTotals };
}
