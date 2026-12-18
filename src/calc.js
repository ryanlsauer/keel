// Pure calculations. Everything takes (state, scope) so the household split view is free.
import { kindOf } from './state.js';
import { monthKey, addMonths, monthsBetween } from './format.js';

export const sum = (arr, f = (x) => x) => arr.reduce((t, x) => t + (Number(f(x)) || 0), 0);
export const inScope = (scope, owner) => scope === 'all' || (owner || 'A') === scope;

export function accountOwner(state, id) {
  return state.accounts.find((a) => a.id === id)?.owner || 'J';
}

export function scoped(state, scope) {
  return {
    accounts: state.accounts.filter((a) => inScope(scope, a.owner)),
    envelopes: state.envelopes.filter((e) => inScope(scope, accountOwner(state, e.parentId))),
    income: state.income.filter((i) => inScope(scope, i.owner)),
    fixed: state.fixed.filter((f) => inScope(scope, f.owner)),
    variable: state.variable.filter((v) => inScope(scope, v.owner)),
  };
}

export function balanceSheet(accounts) {
  const assets = sum(accounts.filter((a) => kindOf(a) === 'asset'), (a) => a.balance);
  const liabilities = sum(accounts.filter((a) => kindOf(a) === 'liability'), (a) => a.balance);
  return { assets, liabilities, net: assets - liabilities };
}

/** Planned monthly transfers into savings: dedicated accounts and virtual envelopes. */
export function savingsPlan(state, scope) {
  const s = scoped(state, scope);
  const acc = s.accounts.filter((a) => kindOf(a) === 'asset' && a.monthly > 0)
    .map((a) => ({ id: a.id, name: a.name, amount: a.monthly, owner: a.owner, where: null }));
  const env = s.envelopes.filter((e) => e.monthly > 0).map((e) => {
    const parent = state.accounts.find((a) => a.id === e.parentId);
    return { id: e.id, name: e.name, amount: e.monthly, owner: parent?.owner || 'J', where: parent?.name || null };
  });
  return [...acc, ...env];
}

export function safeToSpend(state, scope) {
  const s = scoped(state, scope);
  const m = state.month;
  const cashAccounts = s.accounts.filter((a) => a.spendable && kindOf(a) === 'asset');
  const cash = sum(cashAccounts, (a) => a.balance);
  const billsLeft = s.fixed.filter((f) => !m.paid[f.id]).sort((a, b) => (a.dueDay || 99) - (b.dueDay || 99));
  const transfersLeft = savingsPlan(state, scope).filter((t) => !m.funded[t.id]);
  const cardsList = s.accounts.filter((a) => kindOf(a) === 'liability' && a.payInFull);
  const bills = sum(billsLeft, (f) => f.amount);
  const savings = sum(transfersLeft, (t) => t.amount);
  const cards = sum(cardsList, (a) => a.balance);
  const variableLeft = sum(s.variable, (v) => Math.max(0, (v.limit || 0) - (v.actual || 0)));
  return { cash, bills, savings, cards, variableLeft, safe: cash - bills - savings - cards, billsLeft, transfersLeft, cashCount: cashAccounts.length, cardCount: cardsList.length };
}

export function monthPlan(state, scope) {
  const s = scoped(state, scope);
  const m = state.month;
  const plan = savingsPlan(state, scope);
  return {
    incomePlanned: sum(s.income, (i) => i.planned),
    incomeActual: sum(s.income, (i) => i.actual ?? 0),
    incomeMissing: s.income.filter((i) => i.actual == null),
    fixedPlanned: sum(s.fixed, (f) => f.amount),
    fixedPaid: sum(s.fixed.filter((f) => m.paid[f.id]), (f) => f.amount),
    varPlanned: sum(s.variable, (v) => v.limit),
    varActual: sum(s.variable, (v) => v.actual),
    savePlanned: sum(plan, (p) => p.amount),
    saveDone: sum(plan.filter((p) => m.funded[p.id]), (p) => p.amount),
  };
}

/* ---------- History ---------- */
export function snapshotSheet(snap, scope) {
  return balanceSheet(snap.accounts.filter((a) => inScope(scope, a.owner)));
}
export function snapshotFlows(snap, scope) {
  const f = (arr) => (arr || []).filter((x) => inScope(scope, x.owner));
  return {
    incomePlanned: sum(f(snap.income), (i) => i.planned),
    incomeActual: sum(f(snap.income), (i) => i.actual ?? 0),
    spendPlanned: sum(f(snap.fixed), (x) => x.amount) + sum(f(snap.variable), (v) => v.limit),
    spendActual: sum(f(snap.fixed).filter((x) => x.paid), (x) => x.amount) + sum(f(snap.variable), (v) => v.actual),
    savePlanned: sum(f(snap.savings), (x) => x.planned),
    saveDone: sum(f(snap.savings).filter((x) => x.done), (x) => x.planned),
  };
}

/** Snapshots plus today's live position, one point per month. */
export function netWorthSeries(state, scope) {
  const now = monthKey();
  const pts = state.snapshots.filter((s) => s.month !== now).map((s) => ({ month: s.month, live: false, ...snapshotSheet(s, scope) }));
  pts.push({ month: now, live: true, ...balanceSheet(scoped(state, scope).accounts) });
  return pts.sort((a, b) => a.month.localeCompare(b.month));
}

/** Snapshot to compare today against: the latest one from an earlier calendar month. */
export function baselineSnapshot(state) {
  const now = monthKey();
  const earlier = state.snapshots.filter((s) => s.month < now);
  return earlier[earlier.length - 1] || null;
}

/** Average monthly change over (up to) the last n months of a {month, value} series. */
export function monthlyRate(points, n = 6) {
  if (points.length < 2) return null;
  const recent = points.slice(-(n + 1));
  const first = recent[0];
  const last = recent[recent.length - 1];
  const months = monthsBetween(first.month, last.month);
  if (months <= 0) return null;
  return (last.value - first.value) / months;
}

export function etaFrom(remaining, rate) {
  if (remaining <= 0) return { reached: true };
  if (!rate || rate <= 0) return { reached: false, months: null };
  const months = Math.ceil(remaining / rate);
  if (months > 600) return { reached: false, months: null, tooFar: true };
  return { reached: false, months, month: addMonths(monthKey(), months) };
}

/** Recent pace of one account or envelope, falling back to its planned monthly amount. */
export function itemPace(state, id, kind) {
  const now = monthKey();
  const pts = [];
  for (const snap of state.snapshots) {
    if (snap.month === now) continue;
    const list = kind === 'envelope' ? snap.envelopes : snap.accounts;
    const hit = (list || []).find((x) => x.id === id);
    if (hit) pts.push({ month: snap.month, value: Number(hit.balance) || 0 });
  }
  const live = (kind === 'envelope' ? state.envelopes : state.accounts).find((x) => x.id === id);
  if (live) pts.push({ month: now, value: live.balance });
  const measured = monthlyRate(pts, 3);
  const planned = live?.monthly || 0;
  if (measured != null && measured > 0) return { rate: measured, basis: 'recent' };
  if (planned > 0) return { rate: planned, basis: 'plan' };
  return { rate: measured ?? 0, basis: measured == null ? 'none' : 'flat' };
}

export function goals(state, scope) {
  const s = scoped(state, scope);
  const out = [];
  for (const a of s.accounts) {
    if (kindOf(a) !== 'asset' || !(a.target > 0)) continue;
    out.push(goalRow(state, a, 'account', a.owner));
  }
  for (const e of s.envelopes) {
    if (!(e.target > 0)) continue;
    const parent = state.accounts.find((a) => a.id === e.parentId);
    out.push({ ...goalRow(state, e, 'envelope', parent?.owner || 'J'), where: parent?.name });
  }
  return out;
}
function goalRow(state, item, kind, owner) {
  const pace = itemPace(state, item.id, kind);
  const remaining = item.target - item.balance;
  return { id: item.id, kind, owner, name: item.name, balance: item.balance, target: item.target, monthly: item.monthly, pct: Math.min(1, Math.max(0, item.balance / item.target)), pace, eta: etaFrom(remaining, pace.rate) };
}

export function milestoneRows(state, scope) {
  const series = netWorthSeries(state, scope);
  const rate = monthlyRate(series.map((p) => ({ month: p.month, value: p.net })), 6);
  const net = series[series.length - 1].net;
  return [...state.milestones].sort((a, b) => a.amount - b.amount).map((m) => ({
    ...m, net, rate, pct: m.amount > 0 ? Math.min(1, Math.max(0, net / m.amount)) : 0, eta: etaFrom(m.amount - net, rate),
  }));
}

export function envelopeGroups(state, scope) {
  return scoped(state, scope).accounts
    .map((a) => {
      const envelopes = state.envelopes.filter((e) => e.parentId === a.id);
      const allocated = sum(envelopes, (e) => e.balance);
      return { account: a, envelopes, allocated, free: a.balance - allocated };
    })
    .filter((g) => g.envelopes.length);
}

/** Who carries what in a two-person household. */
export function contributions(state) {
  const plan = savingsPlan(state, 'all');
  const own = (o) => ({
    income: sum(state.income.filter((i) => i.owner === o), (i) => i.planned),
    fixed: sum(state.fixed.filter((f) => f.owner === o), (f) => f.amount),
    variable: sum(state.variable.filter((v) => v.owner === o), (v) => v.limit),
    savings: sum(plan.filter((p) => p.owner === o), (p) => p.amount),
  });
  const A = own('A'); const B = own('B'); const J = own('J');
  const jointTotal = J.fixed + J.variable + J.savings;
  let shareA = 0.5;
  if (state.settings.split === 'income' && A.income + B.income > 0) shareA = A.income / (A.income + B.income);
  const person = (p, share) => {
    const joint = jointTotal * share;
    const personal = p.fixed + p.variable + p.savings;
    return { ...p, share, joint, personal, left: p.income - personal - joint };
  };
  return { jointTotal, joint: J, A: person(A, shareA), B: person(B, 1 - shareA) };
}
