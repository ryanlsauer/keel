// Data model, defaults, sample data, local persistence, and the store.
import { uid, monthKey, addMonths } from './format.js';

export const STORAGE_KEY = 'keel:v1';

export const TYPE_INFO = {
  checking:   { label: 'Checking', kind: 'asset' },
  savings:    { label: 'Savings', kind: 'asset' },
  emergency:  { label: 'Emergency savings', kind: 'asset' },
  education:  { label: 'Education savings', kind: 'asset' },
  cd:         { label: 'CD', kind: 'asset' },
  retirement: { label: 'Retirement', kind: 'asset' },
  investment: { label: 'Investment', kind: 'asset' },
  cash:       { label: 'Cash', kind: 'asset' },
  otherAsset: { label: 'Other asset', kind: 'asset' },
  credit:     { label: 'Credit card', kind: 'liability' },
  loan:       { label: 'Loan', kind: 'liability' },
};
export const TYPE_ORDER = Object.keys(TYPE_INFO);
export const kindOf = (a) => TYPE_INFO[a.type]?.kind || 'asset';

export function emptyState() {
  return {
    version: 1,
    meta: { sample: false, createdAt: new Date().toISOString() },
    settings: { household: false, names: { A: 'Me', B: 'Partner' }, currency: 'USD', split: 'even' },
    accounts: [],   // {id,name,type,owner,balance,spendable,payInFull,target,monthly,note}
    envelopes: [],  // {id,name,parentId,balance,target,monthly}
    income: [],     // {id,name,owner,planned,actual|null}
    fixed: [],      // {id,name,owner,amount,dueDay}
    variable: [],   // {id,name,owner,limit,actual}
    milestones: [], // {id,label,amount}
    month: { key: monthKey(), paid: {}, funded: {} },
    snapshots: [],  // see makeSnapshot()
  };
}

export function starterState(settings) {
  const s = emptyState();
  if (settings) s.settings = { ...s.settings, ...settings };
  s.variable = ['Groceries', 'Dining out', 'Transportation', 'Fun money'].map((name) => ({ id: uid(), name, owner: 'A', limit: 0, actual: 0 }));
  return s;
}

/** Fill gaps so older or imported data always has every field. */
export function normalize(raw) {
  const base = emptyState();
  const s = { ...base, ...(raw || {}) };
  s.meta = { ...base.meta, ...(raw?.meta || {}) };
  s.settings = { ...base.settings, ...(raw?.settings || {}) };
  s.settings.names = { ...base.settings.names, ...(raw?.settings?.names || {}) };
  for (const k of ['accounts', 'envelopes', 'income', 'fixed', 'variable', 'milestones', 'snapshots']) {
    s[k] = Array.isArray(s[k]) ? s[k] : [];
  }
  s.month = { ...base.month, ...(raw?.month || {}) };
  s.month.paid = s.month.paid || {};
  s.month.funded = s.month.funded || {};
  s.accounts.forEach((a) => { a.owner ||= 'A'; a.balance = Number(a.balance) || 0; a.monthly = Number(a.monthly) || 0; a.target = Number(a.target) || 0; });
  s.envelopes.forEach((e) => { e.balance = Number(e.balance) || 0; e.monthly = Number(e.monthly) || 0; e.target = Number(e.target) || 0; });
  s.income.forEach((i) => { i.owner ||= 'A'; i.planned = Number(i.planned) || 0; if (i.actual !== null && i.actual !== undefined) i.actual = Number(i.actual) || 0; else i.actual = null; });
  s.fixed.forEach((f) => { f.owner ||= 'A'; f.amount = Number(f.amount) || 0; });
  s.variable.forEach((v) => { v.owner ||= 'A'; v.limit = Number(v.limit) || 0; v.actual = Number(v.actual) || 0; });
  s.snapshots.sort((a, b) => a.month.localeCompare(b.month));
  return s;
}

/** Roll into a new month: fixed bills and plans carry over, the month's marks and actuals clear. */
export function startMonth(s, key) {
  s.month = { key, paid: {}, funded: {} };
  s.variable.forEach((v) => { v.actual = 0; });
  s.income.forEach((i) => { i.actual = null; });
}

export function makeSnapshot(s, month, note = '') {
  return {
    month,
    savedAt: new Date().toISOString(),
    note,
    accounts: s.accounts.map(({ id, name, type, owner, balance }) => ({ id, name, type, owner, balance })),
    envelopes: s.envelopes.map(({ id, name, parentId, balance }) => ({ id, name, parentId, balance })),
    income: s.income.map(({ name, owner, planned, actual }) => ({ name, owner, planned, actual })),
    fixed: s.fixed.map(({ id, name, owner, amount }) => ({ name, owner, amount, paid: !!s.month.paid[id] })),
    variable: s.variable.map(({ name, owner, limit, actual }) => ({ name, owner, limit, actual })),
    savings: [
      ...s.accounts.filter((a) => a.monthly > 0).map((a) => ({ name: a.name, owner: a.owner, planned: a.monthly, done: !!s.month.funded[a.id] })),
      ...s.envelopes.filter((e) => e.monthly > 0).map((e) => ({ name: e.name, owner: s.accounts.find((a) => a.id === e.parentId)?.owner || 'J', planned: e.monthly, done: !!s.month.funded[e.id] })),
    ],
  };
}

export function upsertSnapshot(s, snap) {
  s.snapshots = s.snapshots.filter((x) => x.month !== snap.month);
  s.snapshots.push(snap);
  s.snapshots.sort((a, b) => a.month.localeCompare(b.month));
}

/* ---------- Sample household ---------- */
export function sampleState() {
  const s = emptyState();
  s.meta.sample = true;
  s.settings.household = true;
  s.settings.names = { A: 'Me', B: 'Jordan' };
  const A = (name, type, owner, balance, extra = {}) => ({ id: uid(), name, type, owner, balance, spendable: false, payInFull: false, target: 0, monthly: 0, note: '', ...extra });
  const joint = A('Joint checking', 'checking', 'J', 4180, { spendable: true });
  const mine = A('My checking', 'checking', 'A', 1240, { spendable: true });
  const theirs = A('Jordan’s checking', 'checking', 'B', 960, { spendable: true });
  const hys = A('High-yield savings', 'savings', 'J', 18400);
  const ef = A('Emergency fund', 'emergency', 'J', 12000, { target: 18000, monthly: 300 });
  const edu = A('Education savings', 'education', 'A', 3200, { target: 10000, monthly: 150 });
  const cd = A('12-month CD', 'cd', 'A', 5000, { note: 'Matures in August' });
  const k401 = A('401(k)', 'retirement', 'A', 42600);
  const roth = A('Roth IRA', 'retirement', 'B', 15300, { monthly: 250 });
  const card = A('Rewards card', 'credit', 'A', 640, { payInFull: true });
  const loan = A('Student loan', 'loan', 'B', 11800);
  s.accounts = [joint, mine, theirs, hys, ef, edu, cd, k401, roth, card, loan];
  s.envelopes = [
    { id: uid(), name: 'Travel', parentId: hys.id, balance: 2100, target: 4000, monthly: 200 },
    { id: uid(), name: 'Rainy day', parentId: hys.id, balance: 1500, target: 3000, monthly: 100 },
    { id: uid(), name: 'Next apartment move-in', parentId: hys.id, balance: 3800, target: 8000, monthly: 400 },
  ];
  s.income = [
    { id: uid(), name: 'Salary', owner: 'A', planned: 4600, actual: 4600 },
    { id: uid(), name: 'Freelance', owner: 'A', planned: 400, actual: 250 },
    { id: uid(), name: 'Salary', owner: 'B', planned: 3900, actual: null },
  ];
  const F = (name, owner, amount, dueDay) => ({ id: uid(), name, owner, amount, dueDay });
  s.fixed = [
    F('Rent', 'J', 2150, 1), F('Electric', 'J', 95, 12), F('Internet', 'J', 60, 18), F('Renters insurance', 'J', 18, 20),
    F('Streaming', 'J', 23, 9), F('Phone', 'A', 45, 22), F('Gym', 'A', 35, 5), F('Car insurance', 'B', 110, 15),
    F('Student loan payment', 'B', 210, 25),
  ];
  const V = (name, owner, limit, actual) => ({ id: uid(), name, owner, limit, actual });
  s.variable = [
    V('Groceries', 'J', 600, 340), V('Dining out', 'J', 300, 190), V('Transportation', 'J', 260, 110),
    V('Fun money', 'A', 150, 80), V('Fun money', 'B', 150, 45),
  ];
  s.milestones = [{ id: uid(), label: 'Six figures', amount: 100000 }, { id: uid(), label: 'Net worth 150k', amount: 150000 }];
  const key = monthKey();
  s.month = { key, paid: {}, funded: {} };
  for (const f of s.fixed) if (['Rent', 'Streaming', 'Gym'].includes(f.name)) s.month.paid[f.id] = true;
  s.month.funded[ef.id] = true;
  s.month.funded[s.envelopes[0].id] = true;

  // Five prior months of history, walked backwards from today.
  const growth = { [joint.id]: 60, [mine.id]: 30, [theirs.id]: 20, [hys.id]: 700, [ef.id]: 300, [edu.id]: 150, [cd.id]: 17, [k401.id]: 720, [roth.id]: 330, [card.id]: 25, [loan.id]: -190 };
  const wobble = [0, -140, 90, -60, 120, 40];
  for (let i = 5; i >= 1; i--) {
    const past = JSON.parse(JSON.stringify(s));
    past.accounts.forEach((a) => { a.balance = Math.max(0, Math.round(a.balance - (growth[a.id] || 0) * i + wobble[i] * (a.type === 'retirement' ? 3 : 0))); });
    past.envelopes.forEach((e) => { e.balance = Math.max(0, e.balance - e.monthly * i); });
    past.income.forEach((x) => { x.actual = x.planned + (x.name === 'Freelance' ? wobble[i] : 0); });
    past.variable.forEach((v) => { v.actual = Math.round(v.limit * (0.8 + ((i * 7) % 5) / 10)); });
    past.month = { key: addMonths(key, -i), paid: Object.fromEntries(s.fixed.map((f) => [f.id, true])), funded: Object.fromEntries([...s.accounts, ...s.envelopes].map((x) => [x.id, true])) };
    const snap = makeSnapshot(past, addMonths(key, -i));
    const d = new Date(); d.setMonth(d.getMonth() - i); d.setDate(28);
    snap.savedAt = d.toISOString();
    s.snapshots.push(snap);
  }
  return s;
}

/* ---------- Store ---------- */
let state = emptyState();
const listeners = new Set();

export const store = {
  get: () => state,
  replace(next, info = {}) { state = normalize(next); emit(info); },
  update(fn, info = {}) { fn(state); emit(info); },
  subscribe(fn) { listeners.add(fn); return () => listeners.delete(fn); },
};
function emit(info) { for (const fn of listeners) fn(state, info); }

export function loadLocal() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch { return null; }
}
export function saveLocal(s) {
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(s)); return true; } catch { return false; }
}
