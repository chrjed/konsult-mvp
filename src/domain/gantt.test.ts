import { describe, expect, it } from 'vitest';
import { addMonths, ganttAxis, ganttBar, ganttDayPct, ganttEdgePct, monthOf } from './gantt.ts';

describe('addMonths / monthOf', () => {
  it('går över årsskiften åt båda hållen', () => {
    expect(addMonths('2026-12', 1)).toBe('2027-01');
    expect(addMonths('2027-01', -1)).toBe('2026-12');
    expect(addMonths('2026-03', 12)).toBe('2027-03');
    expect(addMonths('2026-03', -15)).toBe('2024-12');
    expect(monthOf('2026-12-19')).toBe('2026-12');
  });
});

describe('ganttAxis', () => {
  it('ger månader med bredd efter antal dagar', () => {
    const axis = ganttAxis('2027-01', 12);
    expect(axis.start).toBe('2027-01-01');
    expect(axis.end).toBe('2027-12-31');
    expect(axis.totalDays).toBe(365);
    expect(axis.months).toHaveLength(12);
    expect(axis.months[1]).toMatchObject({ month: '2027-02', start: '2027-02-01', end: '2027-02-28', days: 28 });
    expect(axis.months[1]!.leftPct).toBeCloseTo((31 / 365) * 100);
    expect(axis.months.reduce((s, m) => s + m.widthPct, 0)).toBeCloseTo(100);
  });

  it('räknar skottår', () => {
    expect(ganttAxis('2028-02', 1).months[0]!.days).toBe(29);
  });
});

describe('ganttBar', () => {
  const axis = ganttAxis('2027-01', 12); // 2027-01-01 – 2027-12-31

  it('placerar en stapel inom axeln, start- och slutdag inräknade', () => {
    const bar = ganttBar({ start_date: '2027-01-01', end_date: '2027-01-31' }, axis);
    expect(bar).toMatchObject({ visible: true, clippedStart: false, clippedEnd: false, openEnded: false });
    expect(bar.leftPct).toBe(0);
    expect(bar.widthPct).toBeCloseTo((31 / 365) * 100);
  });

  it('klipper staplar som börjar före eller slutar efter axeln', () => {
    const bar = ganttBar({ start_date: '2026-11-02', end_date: '2028-02-01' }, axis);
    expect(bar).toMatchObject({ visible: true, clippedStart: true, clippedEnd: true, leftPct: 0 });
    expect(bar.widthPct).toBeCloseTo(100);
  });

  it('döljer projekt helt utanför axeln och säger åt vilket håll', () => {
    expect(ganttBar({ start_date: '2026-03-02', end_date: '2026-10-30' }, axis)).toMatchObject({ visible: false, outside: 'before' });
    expect(ganttBar({ start_date: '2028-01-01', end_date: '2028-03-01' }, axis)).toMatchObject({ visible: false, outside: 'after' });
  });

  it('låter ett projekt utan slutdatum löpa till axelns slut', () => {
    const bar = ganttBar({ start_date: '2027-07-01', end_date: '' }, axis);
    expect(bar).toMatchObject({ visible: true, openEnded: true, clippedEnd: true });
    expect(bar.leftPct + bar.widthPct).toBeCloseTo(100);
  });

  it('ger en endagsstapel bredd en dag', () => {
    expect(ganttBar({ start_date: '2027-03-15', end_date: '2027-03-15' }, axis).widthPct).toBeCloseTo(100 / 365);
  });
});

describe('ganttDayPct', () => {
  const axis = ganttAxis('2027-01', 1);
  it('ger position mitt på dagen, eller null utanför axeln', () => {
    expect(ganttDayPct('2027-01-01', axis)).toBeCloseTo((0.5 / 31) * 100);
    expect(ganttDayPct('2026-12-31', axis)).toBeNull();
    expect(ganttDayPct('2027-02-01', axis)).toBeNull();
  });
});

describe('ganttEdgePct', () => {
  const axis = ganttAxis('2027-01', 1); // 31 dagar
  it('ger början respektive slut på dagen', () => {
    expect(ganttEdgePct('2027-01-01', axis, 'start')).toBe(0);
    expect(ganttEdgePct('2027-01-31', axis, 'end')).toBe(100);
    expect(ganttEdgePct('2027-01-02', axis, 'start')).toBeCloseTo(100 / 31);
  });
  it('begränsas till axeln', () => {
    expect(ganttEdgePct('2026-12-01', axis, 'end')).toBe(0);
    expect(ganttEdgePct('2027-03-01', axis, 'start')).toBe(100);
  });
});
