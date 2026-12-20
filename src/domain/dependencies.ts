// Projektberoenden, Finish-to-Start: ett projekt ska vara klart innan det beroende projektet startar.
// Rena funktioner. Beroenden lagras som `depends_on` (id:n på projekt som måste bli klara först).
import type { Project } from './types.ts';

type DepProject = Pick<Project, 'id' | 'depends_on'>;
type DatedProject = Pick<Project, 'id' | 'name' | 'start_date' | 'end_date' | 'depends_on'>;

/** Beroendena för ett projekt. Saknat fält (äldre data) = inga beroenden. */
export const dependsOn = (project: Pick<Project, 'depends_on'>): number[] => project.depends_on ?? [];

/**
 * Söker en kedja från `from` till `to` via beroenden (from beror på ... som beror på to).
 * Returnerar id:n i kedjan, från och med `from` till och med `to`, eller null.
 */
function findPath(from: number, to: number, deps: ReadonlyMap<number, readonly number[]>): number[] | null {
  const seen = new Set<number>();
  const walk = (id: number): number[] | null => {
    if (id === to) return [id];
    if (seen.has(id)) return null;
    seen.add(id);
    for (const next of deps.get(id) ?? []) {
      const rest = walk(next);
      if (rest) return [id, ...rest];
    }
    return null;
  };
  return walk(from);
}

/**
 * Kedjan som uppstår om `projectId` får bero på `candidateId`, som en cirkel
 * [projectId, candidateId, ..., projectId], eller null om det inte blir någon cirkel.
 * `projectId` null = ett nytt projekt, som inget annat kan bero på ännu.
 */
export function cycleVia(projectId: number | null, candidateId: number, projects: readonly DepProject[]): number[] | null {
  if (projectId == null) return null;
  if (candidateId === projectId) return [projectId, projectId];
  const deps = new Map(projects.map((p) => [p.id, dependsOn(p)]));
  const path = findPath(candidateId, projectId, deps);
  return path ? [projectId, ...path] : null;
}

/**
 * Felmeddelande för en lista beroenden, eller null om den är giltig.
 * Kontrollerar format, okända projekt, beroende på sig själv och cirklar.
 */
export function dependencyError(
  projectId: number | null,
  dependsOnIds: unknown,
  projects: readonly (DepProject & Pick<Project, 'name'>)[],
): string | null {
  if (dependsOnIds == null) return null;
  if (!Array.isArray(dependsOnIds) || !dependsOnIds.every((id) => Number.isInteger(id))) {
    return 'Beroenden måste vara en lista med projekt-id';
  }
  const names = new Map(projects.map((p) => [p.id, p.name]));
  for (const id of dependsOnIds as number[]) {
    if (id === projectId) return 'Ett projekt kan inte bero på sig självt';
    if (!names.has(id)) return `Okänt projekt ${id}`;
  }
  // Pröva mot de övriga projektens beroenden, med detta projekts nya lista.
  const others = projects.filter((p) => p.id !== projectId);
  for (const id of dependsOnIds as number[]) {
    const cycle = cycleVia(projectId, id, others);
    if (cycle) return `Cirkulärt beroende: ${cycle.map((c) => names.get(c) ?? c).join(' → ')}`;
  }
  return null;
}

/** Tar bort dubbletter och sorterar. */
export const normalizeDependencies = (ids: readonly number[]): number[] => [...new Set(ids)].sort((a, b) => a - b);

/** Sant om `project` startar innan `dependency` är klart: samma dag som slutdatumet eller tidigare. */
export const startsBeforeDone = (
  project: Pick<Project, 'start_date'>,
  dependency: Pick<Project, 'end_date'>,
): boolean => project.start_date <= dependency.end_date;

export interface DependencyLink {
  /** Projektet som måste bli klart först. */
  fromId: number;
  /** Projektet som väntar på det. */
  toId: number;
  /** Det beroende projektet startar innan beroendet är klart. */
  conflict: boolean;
}

/** Alla beroenden mellan projekten i listan. Beroenden på projekt som saknas hoppas över. */
export function dependencyLinks(projects: readonly DatedProject[]): DependencyLink[] {
  const byId = new Map(projects.map((p) => [p.id, p]));
  return projects.flatMap((p) =>
    dependsOn(p)
      .map((id) => byId.get(id))
      .filter((dep) => dep !== undefined)
      .map((dep) => ({ fromId: dep.id, toId: p.id, conflict: startsBeforeDone(p, dep) })),
  );
}

/** Beroenden som projektet krockar med (startar innan de är klara). */
export function dependencyConflicts<P extends DatedProject>(project: DatedProject, projects: readonly P[]): P[] {
  const deps = new Set(dependsOn(project));
  return projects.filter((p) => deps.has(p.id) && startsBeforeDone(project, p));
}

/** Projektet och de projekt det är direkt kopplat till (beroenden åt båda hållen). */
export function linkedProjectIds(projectId: number, links: readonly DependencyLink[]): Set<number> {
  const ids = new Set([projectId]);
  for (const l of links) {
    if (l.fromId === projectId) ids.add(l.toId);
    if (l.toId === projectId) ids.add(l.fromId);
  }
  return ids;
}
