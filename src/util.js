export const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
export const lerp = (a, b, t) => a + (b - a) * t;
export const smooth = (a, b, v) => {
  const t = clamp((v - a) / (b - a));
  return t * t * (3 - 2 * t);
};
export const damp = (a, b, k, dt) => lerp(a, b, 1 - Math.exp(-k * dt));
export const $ = (s, root = document) => root.querySelector(s);
export const reduced = matchMedia('(prefers-reduced-motion: reduce)');
export const zl = (n) => `${String(Math.round(n)).replace(/\B(?=(\d{3})+$)/g, '\u00a0')}\u00a0zł`;
const ORPHAN = /(^|[\s(\u00a0])([aiouwz]|na|do|po|od|ze|że)\s+(?=\S)/giu;
/** Polish typography: a one or two letter word must not end a line. */
export const glue = (text) => text.replace(ORPHAN, '$1$2\u00a0').replace(ORPHAN, '$1$2\u00a0');
export function glueAll(root) {
  const walk = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, (n) => (n.parentElement.closest('script, style, select, h1, h2') || !n.data.trim() ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT));
  while (walk.nextNode()) walk.currentNode.data = glue(walk.currentNode.data);
}
const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
/** Colour along [[position, '#hex'], ...]. */
export function ramp(stops, v) {
  let i = 0;
  while (i < stops.length - 2 && v > stops[i + 1][0]) i++;
  const [[a, ca], [b, cb]] = [stops[i], stops[i + 1]];
  const t = clamp((v - a) / (b - a));
  const [x, y] = [hex(ca), hex(cb)];
  return x.map((n, k) => Math.round(lerp(n, y[k], t)));
}
export const rgb = (c) => `rgb(${c.join(' ')})`;
