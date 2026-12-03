/**
 * Picks a clean axis tick (1, 2, 2.5 or 5 × 10^n) giving five to eight gridlines up to `value`.
 * @param {number} value The largest value the chart shows
 * @returns {{tick: number, max: number}} Tick size and the axis maximum
 */
export function axisTicks(value) {
  const raw = (value || 1) / 6;
  const mag = 10 ** Math.floor(Math.log10(raw));
  const tick = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((t) => t >= raw);
  return { tick, max: Math.ceil((value || 1) / tick) * tick };
}

/**
 * Reads a typed amount. French amounts may use spaces between thousands and a decimal comma.
 * @param {string} value The field value
 * @param {boolean} french Whether to accept French number formats
 * @returns {number} The number, 0 when empty, NaN when unreadable
 */
export function readNumber(value, french) {
  const text = value.trim();
  if (!text) return 0;
  if (!french) return Number(text);
  if (!/^[+-]?(?:(?:\d+|\d{1,3}(?:[ \u00a0\u202f]\d{3})+)(?:[.,]\d*)?|[.,]\d+)(?:e[+-]?\d+)?$/i.test(text)) return NaN;
  return Number(text.replace(/[ \u00a0\u202f]/g, '').replace(',', '.'));
}
