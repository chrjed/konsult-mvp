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
  json.allocations.find((x: any) => x.consultant_id === c && x.assignment_id === a && x.week === w);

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
    let json = (await put({ consultant_id: 1, assignment_id: 5, week: '2027-03', allocation_pct: 20 })).json();
    expect(find(json, 1, 5, '2027-03').allocation_pct).toBe(20);
    expect(json.allocations).toHaveLength(140);

    json = (await put({ consultant_id: 4, assignment_id: 3, week: '2027-11', allocation_pct: 50 })).json();
    expect(find(json, 4, 3, '2027-11').allocation_pct).toBe(50);
    expect(json.allocations).toHaveLength(141);

    json = (await put({ consultant_id: 4, assignment_id: 3, week: '2027-11', allocation_pct: 0 })).json();
    expect(find(json, 4, 3, '2027-11')).toBeUndefined();
    expect(json.allocations).toHaveLength(140);
  });

  it.each([
    [{ consultant_id: 1, assignment_id: 1, week: '2027-3', allocation_pct: 10 }, /vecka/],
    [{ consultant_id: 1, assignment_id: 1, week: '2027-03', allocation_pct: 101 }, /0–100/],
    [{ consultant_id: 1, assignment_id: 1, week: '2027-03', allocation_pct: 12.5 }, /0–100/],
    [{ consultant_id: 99, assignment_id: 1, week: '2027-03', allocation_pct: 10 }, /Okänd konsult/],
    [{ consultant_id: 1, assignment_id: 99, week: '2027-03', allocation_pct: 10 }, /Okänt uppdrag/],
    [{}, /heltal/],
  ])('avvisar ogiltig indata %#', async (body, msg) => {
    const res = await put(body);
    expect(res.statusCode).toBe(400);
    expect(res.json().error).toMatch(msg);
  });

  it('POST /api/reset återställer seed', async () => {
    await put({ consultant_id: 1, assignment_id: 1, week: '2027-01', allocation_pct: 0 });
    const json = (await app.inject({ method: 'POST', url: '/api/reset' })).json();
    expect(json.allocations).toHaveLength(140);
  });
});
