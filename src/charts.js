// Hand-drawn SVG line chart. No library, scales with its container.
import { esc, money, monthLabel } from './format.js';

export function lineChart(points, { height = 200, label = 'Chart', key = 'net' } = {}) {
  if (points.length < 2) {
    return `<p class="empty">The line appears after your first saved snapshot. Each check-in adds a point.</p>`;
  }
  const W = 720, H = height, L = 8, R = 92, T = 18, B = 26;
  const vals = points.map((p) => p[key]);
  let lo = Math.min(...vals), hi = Math.max(...vals);
  if (lo === hi) { lo -= 1; hi += 1; }
  const pad = (hi - lo) * 0.12;
  lo -= pad; hi += pad;
  const x = (i) => L + (i * (W - L - R)) / (points.length - 1);
  const y = (v) => T + (1 - (v - lo) / (hi - lo)) * (H - T - B);
  const d = points.map((p, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(p[key]).toFixed(1)}`).join('');
  const zero = lo < 0 && hi > 0 ? `<line class="ch-zero" x1="${L}" x2="${W - R}" y1="${y(0)}" y2="${y(0)}"/>` : '';
  const grid = [hi - pad, (hi + lo) / 2, lo + pad].map((v) =>
    `<line class="ch-grid" x1="${L}" x2="${W - R}" y1="${y(v).toFixed(1)}" y2="${y(v).toFixed(1)}"/><text class="ch-ylab" x="${W - R + 8}" y="${(y(v) + 4).toFixed(1)}">${esc(money(v))}</text>`).join('');
  const step = Math.ceil(points.length / 6);
  const xl = points.map((p, i) => (i % step === 0 || i === points.length - 1)
    ? `<text class="ch-xlab" x="${x(i).toFixed(1)}" y="${H - 6}" text-anchor="${i === 0 ? 'start' : i === points.length - 1 ? 'end' : 'middle'}">${esc(p.live ? 'Now' : monthLabel(p.month, true))}</text>` : '').join('');
  const dots = points.map((p, i) => `<circle class="ch-dot ${p.live ? 'is-live' : ''}" cx="${x(i).toFixed(1)}" cy="${y(p[key]).toFixed(1)}" r="${p.live ? 5 : 3}"><title>${esc((p.live ? 'Now' : monthLabel(p.month)) + ': ' + money(p[key]))}</title></circle>`).join('');
  const summary = points.map((p) => `${p.live ? 'Now' : monthLabel(p.month)} ${money(p[key])}`).join(', ');
  return `<figure class="chart"><svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(label + ': ' + summary)}">${grid}${zero}<path class="ch-line" d="${d}"/>${dots}${xl}</svg></figure>`;
}
