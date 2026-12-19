// Gantt/tidslinje: månader på tidsaxeln och projektstaplar. Rena funktioner, ingen klocka.
// Allt räknas i hela dagar (UTC), så att månadernas bredd blir proportionell mot antal dagar.
import type { IsoDate, Project } from './types.ts';
import { isValidDate } from './week.ts';

/** Månad som "YYYY-MM". */
export type IsoMonth = string;

export interface GanttMonth {
  month: IsoMonth;
  /** Första och sista dagen i månaden. */
  start: IsoDate;
  end: IsoDate;
  days: number;
  /** Position och bredd i procent av hela tidsaxeln. */
  leftPct: number;
  widthPct: number;
}

export interface GanttAxis {
  start: IsoDate;
  /** Sista dagen som syns (inkluderande). */
  end: IsoDate;
  totalDays: number;
  months: GanttMonth[];
}

const DAY = 864e5;
const toDays = (d: IsoDate) => Date.parse(`${d}T00:00:00Z`) / DAY;
const fromDays = (n: number): IsoDate => new Date(n * DAY).toISOString().slice(0, 10);

export function monthOf(date: IsoDate): IsoMonth {
  return date.slice(0, 7);
}

/** Flyttar en månad `n` steg, t.ex. addMonths('2026-12', 1) = '2027-01'. */
export function addMonths(month: IsoMonth, n: number): IsoMonth {
  const [y, m] = month.split('-').map(Number);
  const total = y! * 12 + (m! - 1) + n;
  return `${String(Math.floor(total / 12)).padStart(4, '0')}-${String((total % 12) + 1).padStart(2, '0')}`;
}

/** Tidsaxel med `count` månader från och med `firstMonth`. */
export function ganttAxis(firstMonth: IsoMonth, count: number): GanttAxis {
  const raw = Array.from({ length: Math.max(1, count) }, (_, i) => {
    const month = addMonths(firstMonth, i);
    const startDays = toDays(`${month}-01`);
    const endDays = toDays(`${addMonths(month, 1)}-01`) - 1;
    return { month, startDays, endDays };
  });
  const axisStart = raw[0]!.startDays;
  const axisEnd = raw[raw.length - 1]!.endDays;
  const totalDays = axisEnd - axisStart + 1;
  return {
    start: fromDays(axisStart),
    end: fromDays(axisEnd),
    totalDays,
    months: raw.map((r) => ({
      month: r.month,
      start: fromDays(r.startDays),
      end: fromDays(r.endDays),
      days: r.endDays - r.startDays + 1,
      leftPct: ((r.startDays - axisStart) / totalDays) * 100,
      widthPct: ((r.endDays - r.startDays + 1) / totalDays) * 100,
    })),
  };
}

export interface GanttBar {
  /** false om projektet helt ligger utanför axeln. */
  visible: boolean;
  /** Var projektet ligger om det inte syns. */
  outside?: 'before' | 'after';
  leftPct: number;
  widthPct: number;
  /** Projektet börjar före respektive slutar efter axeln (stapeln är avklippt). */
  clippedStart: boolean;
  clippedEnd: boolean;
  /** Slutdatum saknas eller är ogiltigt: stapeln löper till axelns slut. */
  openEnded: boolean;
}

/** Stapel för ett projekt på axeln. Start- och slutdag räknas båda med. */
export function ganttBar(project: Pick<Project, 'start_date' | 'end_date'>, axis: GanttAxis): GanttBar {
  const axisStart = toDays(axis.start);
  const axisEnd = toDays(axis.end);
  const openEnded = !project.end_date || !isValidDate(project.end_date);
  const start = toDays(project.start_date);
  const end = openEnded ? Math.max(axisEnd, start) : toDays(project.end_date);

  if (end < axisStart || start > axisEnd) {
    return {
      visible: false,
      outside: end < axisStart ? 'before' : 'after',
      leftPct: 0,
      widthPct: 0,
      clippedStart: false,
      clippedEnd: false,
      openEnded,
    };
  }
  const from = Math.max(start, axisStart);
  const to = Math.min(end, axisEnd);
  return {
    visible: true,
    leftPct: ((from - axisStart) / axis.totalDays) * 100,
    widthPct: ((to - from + 1) / axis.totalDays) * 100,
    clippedStart: start < axisStart,
    clippedEnd: openEnded || end > axisEnd,
    openEnded,
  };
}

/** Position för en dag på axeln i procent (mitt på dagen), eller null om den inte syns. */
export function ganttDayPct(date: IsoDate, axis: GanttAxis): number | null {
  const d = toDays(date);
  const start = toDays(axis.start);
  if (d < start || d > toDays(axis.end)) return null;
  return ((d - start + 0.5) / axis.totalDays) * 100;
}

/**
 * Kant på en dag i procent av axeln, begränsad till 0–100.
 * 'start' = dagens början (där en stapel börjar), 'end' = dagens slut (där den slutar).
 */
export function ganttEdgePct(date: IsoDate, axis: GanttAxis, edge: 'start' | 'end'): number {
  const d = toDays(date) - toDays(axis.start) + (edge === 'end' ? 1 : 0);
  return Math.min(100, Math.max(0, (d / axis.totalDays) * 100));
}
