// Domäntyper för konsult-MVP. Speglar db/schema.sql.
// Ren data, inga beroenden – delas av server, klient och beräkningsmodul.

/** ISO 8601-vecka i formatet "YYYY-WW", t.ex. "2027-03". */
export type IsoWeek = string;

export type AssignmentStatus = 'planned' | 'confirmed';

export interface Consultant {
  id: number;
  name: string;
  role: string;
  skills: string[];
  /** Beläggningsbar kapacitet per vecka, 0–100. */
  capacity_pct: number;
}

export interface Assignment {
  id: number;
  name: string;
  status: AssignmentStatus;
}

export interface Allocation {
  id: number;
  consultant_id: number;
  assignment_id: number;
  week: IsoWeek;
  /** 1–100. 0 lagras inte, raden tas bort i stället. */
  allocation_pct: number;
}

/** Status för en cell (konsult x vecka) i beläggningsmatrisen. */
export type CellStatus = 'FREE' | 'FULL' | 'RISK' | 'OVERBOOKED';

/** Resultatet av beräkningsmodulen för en cell (implementeras i steg 2). */
export interface CellSummary {
  consultant_id: number;
  week: IsoWeek;
  capacity: number;
  committed: number;
  planned: number;
  free: number;
  status: CellStatus;
}
