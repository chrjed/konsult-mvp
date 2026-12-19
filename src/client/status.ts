import type { CellStatus, ProjectPhase, ProjectStatus } from '../domain/types.ts';

export const STATUS_LABEL: Record<CellStatus, string> = {
  FREE: 'Ledig',
  FULL: 'Full',
  RISK: 'Risk',
  OVERBOOKED: 'Överbelagd',
};

export const STATUS_ORDER: CellStatus[] = ['FREE', 'FULL', 'RISK', 'OVERBOOKED'];

/** Kort förklaring, visas i legend och tooltip. */
export const STATUS_HELP: Record<CellStatus, string> = {
  FREE: 'Beläggning under kapacitet',
  FULL: 'Exakt full kapacitet',
  RISK: 'Bekräftat ryms, men preliminära projekt ger överbeläggning',
  OVERBOOKED: 'Bekräftat arbete överstiger kapacitet',
};

/** Projektets säkerhet (styr beläggningsberäkningen). */
export const PROJECT_STATUS_LABEL: Record<ProjectStatus, string> = {
  confirmed: 'Bekräftat',
  planned: 'Preliminärt',
};

/** Projektets fas utifrån datum. */
export const PHASE_LABEL: Record<ProjectPhase, string> = {
  UPCOMING: 'Planerat',
  ONGOING: 'Pågående',
  ENDED: 'Avslutat',
};

export const PHASE_ORDER: ProjectPhase[] = ['ONGOING', 'UPCOMING', 'ENDED'];

/** "4 jan 2027" */
export function formatDate(iso: string): string {
  const [y, m, d] = iso.split('-').map(Number);
  const months = ['jan', 'feb', 'mar', 'apr', 'maj', 'jun', 'jul', 'aug', 'sep', 'okt', 'nov', 'dec'];
  return `${d} ${months[m! - 1]} ${y}`;
}

/** "v3 2027" */
export const formatWeek = (week: string) => `v${Number(week.slice(5))} ${week.slice(0, 4)}`;
