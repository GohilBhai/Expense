import { from12h, monthGrid, prettyTime, to12h } from '../src/domain/calendar';

test('month grid is six Monday-first weeks with no gaps', () => {
  const g = monthGrid(2026, 11);
  expect([g.length, g[0], g[41]]).toEqual([42, '2026-11-30', '2027-01-10']);
  expect(new Set(g).size).toBe(42);
  expect(monthGrid(2028, 1)).toContain('2028-02-29');
});
test('12-hour clock round-trips every minute of the day', () => {
  for (let n = 0; n < 1440; n++) {
    const t = `${String(Math.floor(n / 60)).padStart(2, '0')}:${String(n % 60).padStart(2, '0')}`;
    const { hour, minute, pm } = to12h(t);
    expect(from12h(hour, minute, pm)).toBe(t);
  }
  expect([prettyTime('00:05'), prettyTime('12:00')]).toEqual(['12:05 AM', '12:00 PM']);
});
