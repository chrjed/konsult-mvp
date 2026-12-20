import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { buildApp } from './app.ts';
import { openDb } from './db.ts';

let app: ReturnType<typeof buildApp>;
beforeEach(() => {
  app = buildApp(openDb(':memory:'));
});
afterEach(() => app.close());

const put = (body: object) => app.inject({ method: 'PUT', url: '/api/allocations', payload: body });
const find = (json: any, c: number, a: number, w: string) =>
  json.allocations.find((x: any) => x.consultant_id === c && x.project_id === a && x.week === w);

describe('API', () => {
  it('GET /api/data ger seed-datan', async () => {
    const res = await app.inject({ method: 'GET', url: '/api/data' });
    expect(res.statusCode).toBe(200);
    const json = res.json();
    expect(json.consultants).toHaveLength(10);
    expect(json.consultants[0].skills).toBeInstanceOf(Array);
    expect(json.allocations).toHaveLength(140);
  });

  it('uppdaterar, skapar och tar bort allokeringar', async () => {
    let json = (await put({ consultant_id: 1, project_id: 5, week: '2027-03', allocation_pct: 20 })).json();
    expect(find(json, 1, 5, '2027-03').allocation_pct).toBe(20);
    expect(json.allocations).toHaveLength(140);

    json = (await put({ consultant_id: 4, project_id: 3, week: '2027-11', allocation_pct: 50 })).json();
    expect(find(json, 4, 3, '2027-11').allocation_pct).toBe(50);
    expect(json.allocations).toHaveLength(141);

    json = (await put({ consultant_id: 4, project_id: 3, week: '2027-11', allocation_pct: 0 })).json();
    expect(find(json, 4, 3, '2027-11')).toBeUndefined();
    expect(json.allocations).toHaveLength(140);
  });

  it.each([
    [{ consultant_id: 1, project_id: 1, week: '2027-3', allocation_pct: 10 }, /vecka/],
    [{ consultant_id: 1, project_id: 1, week: '2027-03', allocation_pct: 101 }, /0–100/],
    [{ consultant_id: 1, project_id: 1, week: '2027-03', allocation_pct: 12.5 }, /0–100/],
    [{ consultant_id: 99, project_id: 1, week: '2027-03', allocation_pct: 10 }, /Okänd konsult/],
    [{ consultant_id: 1, project_id: 99, week: '2027-03', allocation_pct: 10 }, /Okänt projekt/],
    [{}, /heltal/],
  ])('avvisar ogiltig indata %#', async (body, msg) => {
    const res = await put(body);
    expect(res.statusCode).toBe(400);
    expect(res.json().error).toMatch(msg);
  });

  it('POST /api/reset återställer seed', async () => {
    await put({ consultant_id: 1, project_id: 1, week: '2027-01', allocation_pct: 0 });
    const json = (await app.inject({ method: 'POST', url: '/api/reset' })).json();
    expect(json.allocations).toHaveLength(140);
  });
});

describe('API: allokering mot projektets period', () => {
  it('avvisar en vecka utanför projektet men tillåter att ta bort', async () => {
    // Molnmigrering (3) pågår 2027-01-04 – 2027-03-31.
    const res = await put({ consultant_id: 4, project_id: 3, week: '2027-20', allocation_pct: 50 });
    expect(res.statusCode).toBe(400);
    expect(res.json().error).toMatch(/utanför projektet Molnmigrering/);
    expect((await put({ consultant_id: 4, project_id: 3, week: '2027-20', allocation_pct: 0 })).statusCode).toBe(200);
  });
});

describe('API: projekt', () => {
  const body = { name: 'Nytt', status: 'planned', start_date: '2027-02-01', end_date: '2027-02-28', description: '' };
  const post = (b: object) => app.inject({ method: 'POST', url: '/api/projects', payload: b });
  const update = (id: number | string, b: object) => app.inject({ method: 'PUT', url: `/api/projects/${id}`, payload: b });
  const del = (id: number | string) => app.inject({ method: 'DELETE', url: `/api/projects/${id}` });

  it('skapar ett projekt och normaliserar fälten', async () => {
    const res = await post({ ...body, name: '  Nytt  ' });
    expect(res.statusCode).toBe(200);
    const json = res.json();
    expect(json.projects.find((p: any) => p.id === json.id)).toEqual({
      id: json.id, ...body, name: 'Nytt', description: null, depends_on: [],
    });
  });

  it('svarar 400 med fältfel', async () => {
    const res = await post({ ...body, name: '', end_date: '2027-01-01' });
    expect(res.statusCode).toBe(400);
    expect(res.json().fields).toEqual({ name: 'Ange ett namn', end_date: 'Slutdatum kan inte vara före startdatum' });
    expect((await post({})).json().fields.start_date).toBe('Ange startdatum');
  });

  it('redigerar ett projekt', async () => {
    const res = await update(4, { ...body, name: 'Mobilapp', start_date: '2027-01-04', end_date: '2027-05-31', description: 'Ny text' });
    expect(res.statusCode).toBe(200);
    expect(res.json().projects.find((p: any) => p.id === 4)).toMatchObject({ name: 'Mobilapp', end_date: '2027-05-31', description: 'Ny text' });
  });

  it('stoppar en ny period som inte täcker befintliga allokeringar', async () => {
    // Kundportal (1) har allokeringar 2027-01 – 2027-12.
    const res = await update(1, { ...body, name: 'Kundportal 2.0', status: 'confirmed', start_date: '2027-01-04', end_date: '2027-02-28' });
    expect(res.statusCode).toBe(400);
    expect(res.json().error).toMatch(/allokeringar ligger utanför den nya perioden \(vecka 2027-09 – 2027-12\)/);
  });

  it('tar bort ett projekt med dess allokeringar', async () => {
    const before = (await app.inject({ method: 'GET', url: '/api/data' })).json();
    const count = before.allocations.filter((a: any) => a.project_id === 1).length;
    const json = (await del(1)).json();
    expect(json.projects.some((p: any) => p.id === 1)).toBe(false);
    expect(json.allocations).toHaveLength(140 - count);
  });

  it('svarar 404 för okänt projekt', async () => {
    expect((await update(999, body)).statusCode).toBe(404);
    expect((await del(999)).statusCode).toBe(404);
    expect((await del('abc')).statusCode).toBe(404);
  });
});

describe('API: projektberoenden', () => {
  const body = { name: 'Nytt', status: 'planned', start_date: '2027-08-02', end_date: '2027-08-31', description: '' };
  const post = (b: object) => app.inject({ method: 'POST', url: '/api/projects', payload: b });
  const update = (id: number, b: object) => app.inject({ method: 'PUT', url: `/api/projects/${id}`, payload: b });
  const projectOf = (json: any, id: number) => json.projects.find((p: any) => p.id === id);
  // Seed: Kundportal 2.0 (1) beror på Intranät (6), Molnmigrering (3) på Dataplattform (2).
  const kundportal = { name: 'Kundportal 2.0', status: 'confirmed', start_date: '2026-11-02', end_date: '2027-06-30', description: '' };

  it('seed-datan har beroenden', async () => {
    const json = (await app.inject({ method: 'GET', url: '/api/data' })).json();
    expect(projectOf(json, 1).depends_on).toEqual([6]);
    expect(projectOf(json, 3).depends_on).toEqual([2]);
    expect(projectOf(json, 4).depends_on).toEqual([]);
  });

  it('skapar med beroenden, tar bort dubbletter', async () => {
    const json = (await post({ ...body, depends_on: [5, 1, 5] })).json();
    expect(projectOf(json, json.id).depends_on).toEqual([1, 5]);
  });

  it('behåller beroendena om fältet saknas och ersätter dem annars', async () => {
    let json = (await update(1, kundportal)).json();
    expect(projectOf(json, 1).depends_on).toEqual([6]);
    json = (await update(1, { ...kundportal, depends_on: [] })).json();
    expect(projectOf(json, 1).depends_on).toEqual([]);
  });

  it('avvisar beroende på sig självt, okända projekt och cirklar', async () => {
    let res = await update(1, { ...kundportal, depends_on: [1] });
    expect(res.statusCode).toBe(400);
    expect(res.json().fields.depends_on).toMatch(/sig självt/);
    expect((await update(1, { ...kundportal, depends_on: [99] })).json().error).toMatch(/Okänt projekt/);
    // Intranät (6) kan inte bero på Kundportal (1), som redan beror på Intranät.
    res = await update(6, {
      name: 'Intranät', status: 'confirmed', start_date: '2026-03-02', end_date: '2026-10-30', description: '', depends_on: [1],
    });
    expect(res.statusCode).toBe(400);
    expect(res.json().error).toBe('Cirkulärt beroende: Intranät → Kundportal 2.0 → Intranät');
  });

  it('sparar trots datumkrock (bara en varning)', async () => {
    const res = await update(1, { ...kundportal, depends_on: [6, 2] });
    expect(res.statusCode).toBe(200);
  });

  it('tar bort kopplingar när ett projekt tas bort', async () => {
    const json = (await app.inject({ method: 'DELETE', url: '/api/projects/6' })).json();
    expect(projectOf(json, 1).depends_on).toEqual([]);
  });
});

describe('API: konsulter', () => {
  const body = { name: '  Kim Lund ', role: 'Utvecklare', skills: [' React', 'react', '', 'Go'], capacity_pct: 50 };

  it('skapar en konsult och städar indata', async () => {
    const res = await app.inject({ method: 'POST', url: '/api/consultants', payload: body });
    expect(res.statusCode).toBe(200);
    const json = res.json();
    const kim = json.consultants.find((c: any) => c.id === json.id);
    expect(kim).toEqual({ id: json.id, name: 'Kim Lund', role: 'Utvecklare', skills: ['React', 'Go'], capacity_pct: 50 });
    expect(json.consultants).toHaveLength(11);
  });

  it('ändrar tillgänglig tid och behåller allokeringarna', async () => {
    const res = await app.inject({
      method: 'PUT',
      url: '/api/consultants/1',
      payload: { name: 'Anna Lindqvist', role: 'Utvecklare', skills: [], capacity_pct: 40 },
    });
    expect(res.statusCode).toBe(200);
    const json = res.json();
    expect(json.consultants.find((c: any) => c.id === 1).capacity_pct).toBe(40);
    expect(json.allocations).toHaveLength(140);
  });

  it('tar bort en konsult med dess allokeringar', async () => {
    const before = (await app.inject({ method: 'GET', url: '/api/data' })).json();
    const own = before.allocations.filter((a: any) => a.consultant_id === 1).length;
    expect(own).toBeGreaterThan(0);
    const res = await app.inject({ method: 'DELETE', url: '/api/consultants/1' });
    expect(res.statusCode).toBe(200);
    const json = res.json();
    expect(json.consultants.find((c: any) => c.id === 1)).toBeUndefined();
    expect(json.allocations).toHaveLength(140 - own);
  });

  it.each([
    [{ ...body, name: ' ' }, 'name'],
    [{ ...body, role: '' }, 'role'],
    [{ ...body, capacity_pct: 101 }, 'capacity_pct'],
    [{ ...body, capacity_pct: 12.5 }, 'capacity_pct'],
    [{ ...body, capacity_pct: undefined }, 'capacity_pct'],
    [{ ...body, skills: 'React' }, 'skills'],
  ])('avvisar ogiltig indata %#', async (payload, field) => {
    const res = await app.inject({ method: 'POST', url: '/api/consultants', payload });
    expect(res.statusCode).toBe(400);
    expect(res.json().fields[field]).toBeTruthy();
  });

  it('svarar 404 för okänd konsult', async () => {
    expect((await app.inject({ method: 'PUT', url: '/api/consultants/99', payload: body })).statusCode).toBe(404);
    expect((await app.inject({ method: 'DELETE', url: '/api/consultants/99' })).statusCode).toBe(404);
    expect((await app.inject({ method: 'DELETE', url: '/api/consultants/x' })).statusCode).toBe(404);
  });
});
