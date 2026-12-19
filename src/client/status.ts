import type { CellStatus } from '../domain/types.ts';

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
  RISK: 'Bekräftat ryms, men planerat ger överbeläggning',
  OVERBOOKED: 'Bekräftat arbete överstiger kapacitet',
};
