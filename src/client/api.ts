import type { Allocation, Assignment, Consultant } from '../domain/types.ts';

export interface AllData {
  consultants: Consultant[];
  assignments: Assignment[];
  allocations: Allocation[];
}

async function call(method: string, url: string, body?: unknown): Promise<AllData> {
  const res = await fetch(url, {
    method,
    headers: body ? { 'Content-Type': 'application/json' } : undefined,
    body: body ? JSON.stringify(body) : undefined,
  });
  const json = await res.json();
  if (!res.ok) throw new Error(json.error ?? `Fel ${res.status}`);
  return json as AllData;
}

export const fetchData = () => call('GET', '/api/data');
export const resetData = () => call('POST', '/api/reset');
export const setAllocation = (input: {
  consultant_id: number;
  assignment_id: number;
  week: string;
  allocation_pct: number;
}) => call('PUT', '/api/allocations', input);
