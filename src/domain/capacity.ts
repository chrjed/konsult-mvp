// Ren beräkningsmodul: committed, planned, free och cellstatus.
// Inga beroenden på databas, klocka eller UI. Reglerna står i CLAUDE.md.
import type {
  Allocation,
  CellStatus,
  CellSummary,
  Consultant,
  IsoWeek,
  Project,
} from './types.ts';
import { weekRange } from './week.ts';

/** Status för en cell. Utvärderas uppifrån och ned, första träff gäller. */
export function cellStatus(capacity: number, committed: number, planned: number): CellStatus {
  const total = committed + planned;
  if (committed > capacity) return 'OVERBOOKED';
  if (total > capacity) return 'RISK';
  if (total === capacity) return 'FULL';
  return 'FREE';
}

/**
 * Summerar en cell (konsult x vecka). `allocations` får innehålla rader för andra
 * konsulter och veckor; de filtreras bort.
 */
export function summarizeCell(
  consultant: Consultant,
  week: IsoWeek,
  allocations: readonly Allocation[],
  projectsById: ReadonlyMap<number, Project>,
): CellSummary {
  let committed = 0;
  let planned = 0;
  for (const a of allocations) {
    if (a.consultant_id !== consultant.id || a.week !== week) continue;
    const project = projectsById.get(a.project_id);
    if (!project) throw new Error(`Allokering ${a.id} pekar på okänt projekt ${a.project_id}`);
    if (project.status === 'confirmed') committed += a.allocation_pct;
    else planned += a.allocation_pct;
  }
  const capacity = consultant.capacity_pct;
  return {
    consultant_id: consultant.id,
    week,
    capacity,
    committed,
    planned,
    free: Math.max(0, capacity - committed - planned),
    status: cellStatus(capacity, committed, planned),
  };
}

export interface MatrixRow {
  consultant: Consultant;
  cells: CellSummary[]; // en per vecka, i samma ordning som `weeks`
}

export interface CapacityData {
  consultants: readonly Consultant[];
  projects: readonly Project[];
  allocations: readonly Allocation[];
}

export function indexProjects(projects: readonly Project[]): Map<number, Project> {
  return new Map(projects.map((p) => [p.id, p]));
}

/** Beläggningsmatris: en rad per konsult (i inmatad ordning), en cell per vecka. */
export function buildMatrix(data: CapacityData, weeks: readonly IsoWeek[]): MatrixRow[] {
  const byId = indexProjects(data.projects);
  // Gruppera per konsult och vecka en gång, så att varje cell bara ser sina egna rader.
  const grouped = new Map<string, Allocation[]>();
  for (const a of data.allocations) {
    const key = `${a.consultant_id}|${a.week}`;
    const list = grouped.get(key);
    if (list) list.push(a);
    else grouped.set(key, [a]);
  }
  return data.consultants.map((consultant) => ({
    consultant,
    cells: weeks.map((week) =>
      summarizeCell(consultant, week, grouped.get(`${consultant.id}|${week}`) ?? [], byId),
    ),
  }));
}

export interface BenchEntry {
  consultant: Consultant;
  /** Summa `free` över perioden (0 – 100 x antal veckor). */
  freeTotal: number;
  cells: CellSummary[];
}

/**
 * Bänkvy: konsulter sorterade på mest fri kapacitet under `count` veckor från
 * `fromWeek` (standard 4). Lika värde sorteras på namn.
 */
export function benchList(data: CapacityData, fromWeek: IsoWeek, count = 4): BenchEntry[] {
  const weeks = weekRange(fromWeek, count);
  return buildMatrix(data, weeks)
    .map(({ consultant, cells }) => ({
      consultant,
      cells,
      freeTotal: cells.reduce((sum, c) => sum + c.free, 0),
    }))
    .sort((a, b) => b.freeTotal - a.freeTotal || a.consultant.name.localeCompare(b.consultant.name, 'sv'));
}
