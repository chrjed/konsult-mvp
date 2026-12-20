// Domäntyper för konsult-MVP. Speglar db/schema.sql.
// Ren data, inga beroenden – delas av server, klient och beräkningsmodul.

/** ISO 8601-vecka i formatet "YYYY-WW", t.ex. "2027-03". */
export type IsoWeek = string;

/** Kalenderdatum i formatet "YYYY-MM-DD". */
export type IsoDate = string;

/**
 * Hur säkert projektet är. Styr beläggningsberäkningen:
 * confirmed räknas som committed, planned som planned (preliminärt).
 * Visas i UI som "Bekräftat" / "Preliminärt".
 */
export type ProjectStatus = 'planned' | 'confirmed';

/** Var projektet är i tiden, räknat från dagens datum. Visas som Planerat / Pågående / Avslutat. */
export type ProjectPhase = 'UPCOMING' | 'ONGOING' | 'ENDED';

export interface Consultant {
  id: number;
  name: string;
  role: string;
  skills: string[];
  /** Beläggningsbar kapacitet per vecka, 0–100. */
  capacity_pct: number;
}

/** Indata för att skapa eller ändra en konsult. Saknas skills räknas det som en tom lista. */
export type ConsultantInput = Omit<Consultant, 'id' | 'skills'> & { skills?: string[] };

export interface Project {
  id: number;
  name: string;
  status: ProjectStatus;
  start_date: IsoDate;
  /** Inte före start_date. */
  end_date: IsoDate;
  description: string | null;
  /**
   * Projekt som måste vara klara innan detta startar (Finish-to-Start).
   * Saknas fältet (äldre data eller anrop) räknas det som inga beroenden.
   */
  depends_on?: number[];
}

/** Indata för att skapa eller ändra ett projekt. */
export type ProjectInput = Omit<Project, 'id'>;

/** En konsults koppling till ett projekt en viss vecka. */
export interface Allocation {
  id: number;
  consultant_id: number;
  project_id: number;
  week: IsoWeek;
  /** 1–100. 0 lagras inte, raden tas bort i stället. */
  allocation_pct: number;
}

/** Status för en cell (konsult x vecka) i beläggningsmatrisen. */
export type CellStatus = 'FREE' | 'FULL' | 'RISK' | 'OVERBOOKED';

/** Resultatet av beräkningsmodulen för en cell. */
export interface CellSummary {
  consultant_id: number;
  week: IsoWeek;
  capacity: number;
  committed: number;
  planned: number;
  free: number;
  status: CellStatus;
}
