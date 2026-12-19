import { describe, expect, it } from 'vitest';
import { addWeeks, compareWeeks, isValidWeek, parseWeek, weekOfDate, weekRange, weeksInYear } from './week.ts';

describe('weeksInYear', () => {
  it('ger 53 för år med vecka 53', () => {
    expect(weeksInYear(2020)).toBe(53); // skottår, 1 jan onsdag
    expect(weeksInYear(2026)).toBe(53); // 1 jan torsdag
  });
  it('ger 52 för vanliga år', () => {
    expect(weeksInYear(2025)).toBe(52);
    expect(weeksInYear(2027)).toBe(52);
  });
});

describe('isValidWeek / parseWeek', () => {
  it('godtar nollutfyllda veckor', () => {
    expect(isValidWeek('2027-01')).toBe(true);
    expect(parseWeek('2027-12')).toEqual({ year: 2027, week: 12 });
  });
  it('avvisar fel format och veckor som inte finns', () => {
    for (const bad of ['2027-1', '2027-W01', '2027-00', '2027-53', '27-01', '']) {
      expect(isValidWeek(bad)).toBe(false);
    }
    expect(isValidWeek('2026-53')).toBe(true);
    expect(() => parseWeek('2027-53')).toThrow(/Ogiltig vecka/);
  });
});

describe('weekOfDate', () => {
  it('använder ISO-veckoåret, inte kalenderåret', () => {
    expect(weekOfDate(new Date('2024-12-30T12:00:00Z'))).toBe('2025-01');
    expect(weekOfDate(new Date('2027-01-01T12:00:00Z'))).toBe('2026-53');
    expect(weekOfDate(new Date('2027-01-04T12:00:00Z'))).toBe('2027-01');
    expect(weekOfDate(new Date('2026-12-18T12:00:00Z'))).toBe('2026-51');
  });
});

describe('addWeeks / weekRange', () => {
  it('går över årsskiften och vecka 53', () => {
    expect(addWeeks('2026-52', 1)).toBe('2026-53');
    expect(addWeeks('2026-53', 1)).toBe('2027-01');
    expect(addWeeks('2027-01', -1)).toBe('2026-53');
    expect(addWeeks('2027-52', 1)).toBe('2028-01');
  });
  it('ger en sammanhängande följd', () => {
    expect(weekRange('2026-52', 4)).toEqual(['2026-52', '2026-53', '2027-01', '2027-02']);
    expect(weekRange('2027-01', 0)).toEqual([]);
  });
  it('sorterar rätt', () => {
    expect(['2027-02', '2026-53', '2027-01'].sort(compareWeeks)).toEqual(['2026-53', '2027-01', '2027-02']);
  });
});
