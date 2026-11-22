/** Polish digit grouping for counters: integers below 10 000 stay as they are, larger ones get a no-break space every three digits from the right. */
export function groupDigits(n: number): string {
  const digits = String(Math.trunc(n));
  if (Math.abs(n) < 10000) return digits;
  return digits.replace(/\B(?=(\d{3})+(?!\d))/g, " ");
}
