/** Easter Sunday (Gregorian), anonymous algorithm. */
export function easter(y) {
  const a = y % 19, b = Math.floor(y / 100), c = y % 100, d = Math.floor(b / 4), e = b % 4;
  const g = Math.floor((8 * b + 13) / 25), h = (19 * a + b - d - g + 15) % 30, i = Math.floor(c / 4), k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451);
  const n = h + l - 7 * m + 114;
  return new Date(y, Math.floor(n / 31) - 1, (n % 31) + 1);
}
const FIXED = ['1-1', '1-6', '5-1', '5-3', '8-15', '11-1', '11-11', '12-24', '12-25', '12-26'];
export function isHoliday(d) {
  if (FIXED.includes(`${d.getMonth() + 1}-${d.getDate()}`)) return true;
  const e = easter(d.getFullYear());
  const days = Math.round((new Date(d.getFullYear(), d.getMonth(), d.getDate()) - e) / 864e5);
  return days === 0 || days === 1 || days === 60;
}
export const isOpenDay = (d) => d.getDay() !== 0 && !isHoliday(d);
