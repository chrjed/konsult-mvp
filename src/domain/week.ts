// ISO 8601-veckor i formatet "YYYY-WW". Rena funktioner, ingen klocka.
import type { IsoDate, IsoWeek } from './types.ts';

export interface WeekParts {
  year: number;
  week: number;
}

const WEEK_RE = /^(\d{4})-(\d{2})$/;

/** Antal ISO-veckor i ett ISO-veckoår (52 eller 53). */
export function weeksInYear(year: number): number {
  // Ett år har vecka 53 om 1 jan är en torsdag, eller en onsdag under skottår.
  const jan1 = new Date(Date.UTC(year, 0, 1)).getUTCDay(); // 0 = söndag
  const leap = (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
  return jan1 === 4 || (leap && jan1 === 3) ? 53 : 52;
}

export function isValidWeek(value: string): boolean {
  const m = WEEK_RE.exec(value);
  if (!m) return false;
  const year = Number(m[1]);
  const week = Number(m[2]);
  return week >= 1 && week <= weeksInYear(year);
}

export function parseWeek(value: IsoWeek): WeekParts {
  if (!isValidWeek(value)) throw new Error(`Ogiltig vecka: "${value}" (förväntat YYYY-WW)`);
  const [y, w] = value.split('-');
  return { year: Number(y), week: Number(w) };
}

export function formatWeek({ year, week }: WeekParts): IsoWeek {
  return `${String(year).padStart(4, '0')}-${String(week).padStart(2, '0')}`;
}

/** Måndagen i en ISO-vecka, som UTC-datum. */
function mondayOf({ year, week }: WeekParts): Date {
  // 4 januari ligger alltid i vecka 1.
  const jan4 = new Date(Date.UTC(year, 0, 4));
  const dow = (jan4.getUTCDay() + 6) % 7; // 0 = måndag
  return new Date(Date.UTC(year, 0, 4 - dow + (week - 1) * 7));
}

/** ISO-veckan som ett datum ligger i (datumets UTC-dag används). */
export function weekOfDate(date: Date): IsoWeek {
  const d = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
  const dow = (d.getUTCDay() + 6) % 7; // 0 = måndag
  d.setUTCDate(d.getUTCDate() - dow + 3); // torsdagen i samma vecka avgör året
  const year = d.getUTCFullYear();
  const week = Math.round((d.getTime() - mondayOf({ year, week: 1 }).getTime()) / (7 * 864e5)) + 1;
  return formatWeek({ year, week });
}

export function addWeeks(value: IsoWeek, n: number): IsoWeek {
  const monday = mondayOf(parseWeek(value));
  monday.setUTCDate(monday.getUTCDate() + n * 7);
  return weekOfDate(monday);
}

/** `count` på varandra följande veckor med början i `start`. */
export function weekRange(start: IsoWeek, count: number): IsoWeek[] {
  parseWeek(start);
  return Array.from({ length: Math.max(0, count) }, (_, i) => addWeeks(start, i));
}

export function compareWeeks(a: IsoWeek, b: IsoWeek): number {
  // Formatet är nollutfyllt, så strängjämförelse ger rätt ordning.
  return a < b ? -1 : a > b ? 1 : 0;
}

// --- Kalenderdatum (YYYY-MM-DD) ---

const DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;

/** Sant för ett giltigt datum i formatet YYYY-MM-DD (t.ex. inte 2027-02-30). */
export function isValidDate(value: string): boolean {
  const m = DATE_RE.exec(value);
  if (!m) return false;
  const d = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])));
  return d.toISOString().slice(0, 10) === value;
}

function parseDate(value: IsoDate): Date {
  if (!isValidDate(value)) throw new Error(`Ogiltigt datum: "${value}" (förväntat YYYY-MM-DD)`);
  return new Date(`${value}T00:00:00Z`);
}

const toIsoDate = (d: Date): IsoDate => d.toISOString().slice(0, 10);

/** Datumet i lokal tid som YYYY-MM-DD. Används för "idag" i klienten. */
export function localIsoDate(date: Date): IsoDate {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

/** ISO-veckan som ett datum (YYYY-MM-DD) ligger i. */
export function weekOfIsoDate(value: IsoDate): IsoWeek {
  return weekOfDate(parseDate(value));
}

/** Måndag och söndag i en vecka, som YYYY-MM-DD. */
export function weekBounds(value: IsoWeek): { monday: IsoDate; sunday: IsoDate } {
  const monday = mondayOf(parseWeek(value));
  const sunday = new Date(monday);
  sunday.setUTCDate(sunday.getUTCDate() + 6);
  return { monday: toIsoDate(monday), sunday: toIsoDate(sunday) };
}

/** Alla veckor från `from` till och med `to`. Tom lista om `to` ligger före `from`. */
export function weeksBetween(from: IsoWeek, to: IsoWeek): IsoWeek[] {
  const result: IsoWeek[] = [];
  for (let w = from; compareWeeks(w, to) <= 0; w = addWeeks(w, 1)) result.push(w);
  return result;
}
