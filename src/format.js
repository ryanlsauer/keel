// Small formatting and parsing helpers shared everywhere.

const ESC = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ESC[c]);

let currency = 'USD';
const fmtCache = new Map();
export function setCurrency(code) { currency = code || 'USD'; }

function fmt(cents) {
  const key = currency + cents;
  if (!fmtCache.has(key)) {
    let f;
    try {
      f = new Intl.NumberFormat(undefined, { style: 'currency', currency, minimumFractionDigits: cents ? 2 : 0, maximumFractionDigits: cents ? 2 : 0 });
    } catch {
      f = new Intl.NumberFormat(undefined, { style: 'currency', currency: 'USD', maximumFractionDigits: cents ? 2 : 0 });
    }
    fmtCache.set(key, f);
  }
  return fmtCache.get(key);
}

/** Money for display. Uses a true minus sign so columns line up. */
export function money(n, { sign = false, cents = false } = {}) {
  const v = Number(n) || 0;
  const s = fmt(cents).format(Math.abs(v));
  if (Math.round(v * 100) < 0) return '\u2212' + s;
  if (sign && Math.round(v * 100) > 0) return '+' + s;
  return s;
}

/** Plain number for input fields (always en-US so parsing is predictable). */
export const plain = (n) => (n == null || n === '' ? '' : (Number(n) || 0).toLocaleString('en-US', { maximumFractionDigits: 2 }));

/** Parse user-typed money: "$1,234.50", "(12.00)", "-40" */
export function num(v) {
  if (v == null) return 0;
  let s = String(v).trim();
  const paren = /^\(.*\)$/.test(s);
  s = s.replace(/[^0-9.\-]/g, '');
  let x = parseFloat(s);
  if (!isFinite(x)) return 0;
  if (paren) x = -Math.abs(x);
  return Math.round(x * 100) / 100;
}

export const uid = () => Math.random().toString(36).slice(2, 8) + Date.now().toString(36).slice(-4);

export const monthKey = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;

export function addMonths(key, n) {
  const [y, m] = key.split('-').map(Number);
  return monthKey(new Date(y, m - 1 + n, 1));
}

export function monthsBetween(a, b) {
  const [ya, ma] = a.split('-').map(Number);
  const [yb, mb] = b.split('-').map(Number);
  return (yb - ya) * 12 + (mb - ma);
}

export function monthLabel(key, short = false) {
  const [y, m] = key.split('-').map(Number);
  return new Date(y, m - 1, 1).toLocaleDateString(undefined, short ? { month: 'short', year: 'numeric' } : { month: 'long', year: 'numeric' });
}
export function monthName(key) {
  const [y, m] = key.split('-').map(Number);
  return new Date(y, m - 1, 1).toLocaleDateString(undefined, { month: 'long' });
}

export function ordinal(d) {
  const n = Number(d);
  if (!n) return '';
  const s = ['th', 'st', 'nd', 'rd'];
  const v = n % 100;
  return n + (s[(v - 20) % 10] || s[v] || s[0]);
}

export function shortDate(iso) {
  if (!iso) return '';
  return new Date(iso).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

export function download(filename, text, type = 'text/plain') {
  const blob = new Blob([text], { type });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500);
}

export function toCSV(rows) {
  return rows.map((r) => r.map((c) => {
    const s = c == null ? '' : String(c);
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  }).join(',')).join('\n');
}
