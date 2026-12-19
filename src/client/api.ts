import type { ProjectErrors } from '../domain/projects.ts';
import type { Allocation, Consultant, Project, ProjectInput } from '../domain/types.ts';

export interface AllData {
  consultants: Consultant[];
  projects: Project[];
  allocations: Allocation[];
}

export class ApiError extends Error {
  readonly fields?: ProjectErrors;
  constructor(message: string, fields?: ProjectErrors) {
    super(message);
    this.fields = fields;
  }
}

async function call<T = AllData>(method: string, url: string, body?: unknown): Promise<T> {
  const res = await fetch(url, {
    method,
    headers: body ? { 'Content-Type': 'application/json' } : undefined,
    body: body ? JSON.stringify(body) : undefined,
  });
  const json = await res.json();
  if (!res.ok) throw new ApiError(json.error ?? `Fel ${res.status}`, json.fields);
  return json as T;
}

export const fetchData = () => call('GET', '/api/data');
export const resetData = () => call('POST', '/api/reset');
export const setAllocation = (input: {
  consultant_id: number;
  project_id: number;
  week: string;
  allocation_pct: number;
}) => call('PUT', '/api/allocations', input);

export const createProject = (input: ProjectInput) => call<AllData & { id: number }>('POST', '/api/projects', input);
export const updateProject = (id: number, input: ProjectInput) => call('PUT', `/api/projects/${id}`, input);
export const deleteProject = (id: number) => call('DELETE', `/api/projects/${id}`);
