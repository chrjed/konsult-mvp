import type { Allocation, Consultant, ConsultantInput, Project, ProjectInput } from '../domain/types.ts';

export interface AllData {
  consultants: Consultant[];
  projects: Project[];
  allocations: Allocation[];
}

export class ApiError extends Error {
  /** Fältfel per fältnamn, om servern skickade sådana. */
  readonly fields?: Record<string, string>;
  constructor(message: string, fields?: Record<string, string>) {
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

export const createConsultant = (input: ConsultantInput) =>
  call<AllData & { id: number }>('POST', '/api/consultants', input);
export const updateConsultant = (id: number, input: ConsultantInput) => call('PUT', `/api/consultants/${id}`, input);
export const deleteConsultant = (id: number) => call('DELETE', `/api/consultants/${id}`);
