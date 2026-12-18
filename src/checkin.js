// The monthly check-in: a focused, keyboard-first pass over everything that changes.
import { store, makeSnapshot, upsertSnapshot, startMonth, kindOf, TYPE_INFO } from './state.js';
import { esc, money, plain, num, monthKey, monthLabel, monthName, addMonths } from './format.js';
import { balanceSheet, savingsPlan, sum, snapshotSheet, monthPlan } from './calc.js';
import { delta, toast } from './ui.js';
import { ownerTag } from './views/common.js';

const STEPS = [
  { id: 'balances', title: 'Balances', lede: 'Type each balance from your bank app. Enter jumps to the next one.' },
  { id: 'income', title: 'Income', lede: 'What came in this month. Expected amounts roll over; change one only if it changed for good.' },
  { id: 'bills', title: 'Fixed bills', lede: 'Tick what’s gone out. Adjust an amount if a bill changed.' },
  { id: 'spending', title: 'Spending', lede: 'One rough total per category is enough. Card and bank apps usually show month-to-date by category.' },
  { id: 'savings', title: 'Savings', lede: 'Tick transfers you made and update envelope balances.' },
  { id: 'review', title: 'Review and save', lede: '' },
];

let draft = null;
let step = 0;
let dlg = null;

export function openCheckin() {
  draft = structuredClone(store.get());
  step = 0;
  dlg = document.getElementById('ci');
  dlg.innerHTML = `<div class="ci-shell">
    <header class="ci-head">
      <h2 class="ci-title">Check-in</h2>
      <ol class="ci-steps"></ol>
      <button type="button" class="btn-text" data-ci-close>Close without saving</button>
    </header>
    <div class="ci-body" tabindex="-1"></div>
    <footer class="ci-foot">
      <p class="ci-live" aria-live="polite"></p>
      <button type="button" class="btn-text" data-ci-back>Back</button>
      <button type="button" class="btn" data-ci-next>Next</button>
    </footer>
  </div>`;
  dlg.addEventListener('click', onClick);
  dlg.addEventListener('input', onInput);
  dlg.addEventListener('change', onChange);
  dlg.addEventListener('keydown', onKey);
  dlg.addEventListener('close', () => {
    dlg.removeEventListener('click', onClick);
    dlg.removeEventListener('input', onInput);
    dlg.removeEventListener('change', onChange);
    dlg.removeEventListener('keydown', onKey);
    draft = null;
  }, { once: true });
  dlg.showModal();
  renderStep();
}

function baseline() {
  const earlier = draft.snapshots.filter((s) => s.month < draft.month.key);
  return earlier[earlier.length - 1] || null;
}

function cell(key, value, label, placeholder = '') {
  return `<input class="cell-input" type="text" inputmode="decimal" autocomplete="off" data-ci="${esc(key)}" aria-label="${esc(label)}" value="${esc(plain(value))}" placeholder="${esc(placeholder)}">`;
}

function body() {
  const d = draft;
  const id = STEPS[step].id;
  if (id === 'balances') {
    if (!d.accounts.length) return `<p class="empty">No accounts yet. Close this and add them under Accounts first; the check-in is quicker once they exist.</p>`;
    const base = baseline();
    const prev = (aid) => base?.accounts.find((a) => a.id === aid)?.balance;
    return `<table class="sheet ci-table"><thead><tr><th scope="col">Account</th><th scope="col" class="num">Last time</th><th scope="col" class="num">Now</th></tr></thead><tbody>
      ${d.accounts.map((a) => `<tr><th scope="row">${esc(a.name)} ${ownerTag(d, a.owner)}<span class="row-sub">${esc(TYPE_INFO[a.type]?.label || '')}${kindOf(a) === 'liability' ? ', amount owed' : ''}</span></th>
        <td class="num muted">${prev(a.id) == null ? '' : money(prev(a.id))}</td>
        <td class="num">${cell(`accounts|${a.id}|balance`, a.balance, `${a.name} balance`)}</td></tr>`).join('')}
    </tbody></table>`;
  }
  if (id === 'income') {
    if (!d.income.length) return `<p class="empty">No income sources yet. You can add them under Budget later; this step will pick them up.</p>`;
    return `<table class="sheet ci-table"><thead><tr><th scope="col">Source</th><th scope="col" class="num">Expected</th><th scope="col" class="num">Received</th></tr></thead><tbody>
      ${d.income.map((i) => `<tr><th scope="row">${esc(i.name)} ${ownerTag(d, i.owner)}</th>
        <td class="num">${cell(`income|${i.id}|planned`, i.planned, `${i.name} expected`)}</td>
        <td class="num">${cell(`income|${i.id}|actual`, i.actual, `${i.name} received`, 'Not yet')}</td></tr>`).join('')}
    </tbody></table>
    <button type="button" class="btn-text" data-ci-fill="income">Fill blanks with expected amounts</button>`;
  }
  if (id === 'bills') {
    if (!d.fixed.length) return `<p class="empty">No fixed bills yet. Add rent, utilities, and subscriptions under Budget; they repeat on their own after that.</p>`;
    return `<table class="sheet ci-table"><thead><tr><th scope="col">Bill</th><th scope="col" class="num">Amount</th><th scope="col">Paid</th></tr></thead><tbody>
      ${[...d.fixed].sort((a, b) => (a.dueDay || 99) - (b.dueDay || 99)).map((f) => `<tr><th scope="row">${esc(f.name)} ${ownerTag(d, f.owner)}</th>
        <td class="num">${cell(`fixed|${f.id}|amount`, f.amount, `${f.name} amount`)}</td>
        <td class="chk"><input type="checkbox" data-ci-toggle="paid" data-id="${f.id}" aria-label="${esc(f.name)} paid" ${d.month.paid[f.id] ? 'checked' : ''}></td></tr>`).join('')}
    </tbody></table>
    <button type="button" class="btn-text" data-ci-fill="paid">Mark all paid</button>`;
  }
  if (id === 'spending') {
    if (!d.variable.length) return `<p class="empty">No spending categories yet. Add a few under Budget, like groceries and dining out.</p>`;
    return `<table class="sheet ci-table"><thead><tr><th scope="col">Category</th><th scope="col" class="num">Limit</th><th scope="col" class="num">Spent</th></tr></thead><tbody>
      ${d.variable.map((v) => `<tr><th scope="row">${esc(v.name)} ${ownerTag(d, v.owner)}</th>
        <td class="num">${cell(`variable|${v.id}|limit`, v.limit, `${v.name} limit`)}</td>
        <td class="num">${cell(`variable|${v.id}|actual`, v.actual, `${v.name} spent`)}</td></tr>`).join('')}
    </tbody></table>
    <p class="block-lede">Have a downloaded statement? Use “Tally a bank CSV” on the Budget page any time; it fills these totals without keeping the transactions.</p>`;
  }
  if (id === 'savings') {
    const plan = savingsPlan(d, 'all');
    const envs = d.envelopes;
    if (!plan.length && !envs.length) return `<p class="empty">No savings plans or envelopes yet. Give a savings account a monthly amount, or add envelopes under Accounts.</p>`;
    return `${plan.length ? `<h3 class="ci-sub">Transfers this month</h3><ul class="todos">${plan.map((t) => `<li class="todo">
        <input type="checkbox" id="ci-f-${t.id}" data-ci-toggle="funded" data-id="${t.id}" ${d.month.funded[t.id] ? 'checked' : ''}>
        <label for="ci-f-${t.id}"><span class="todo-name">${esc(t.name)} ${ownerTag(d, t.owner)}</span><span class="todo-meta">${t.where ? `Envelope in ${esc(t.where)}` : 'Savings account'}</span></label>
        <span class="todo-amt">${money(t.amount)}</span></li>`).join('')}</ul>` : ''}
      ${envs.length ? `<h3 class="ci-sub">Envelope balances</h3><table class="sheet ci-table"><tbody>
        ${envs.map((e) => `<tr><th scope="row">${esc(e.name)}<span class="row-sub">Inside ${esc(d.accounts.find((a) => a.id === e.parentId)?.name || 'an account')}</span></th>
          <td class="num">${cell(`envelopes|${e.id}|balance`, e.balance, `${e.name} envelope`)}</td></tr>`).join('')}
      </tbody></table>
      <p class="ci-recon"></p>` : ''}`;
  }
  return review();
}

function review() {
  const d = draft;
  const base = baseline();
  const now = balanceSheet(d.accounts);
  const was = base ? snapshotSheet(base, 'all') : null;
  const changed = d.accounts.map((a) => {
    const p = base?.accounts.find((x) => x.id === a.id);
    return { a, diff: p ? a.balance - p.balance : null };
  }).filter((x) => x.diff == null || Math.round(x.diff) !== 0);
  const plan = monthPlan(d, 'all');
  const months = [d.month.key];
  if (d.month.key !== monthKey()) months.push(monthKey());
  const stale = d.month.key < monthKey();
  return `
    <div class="review-net">
      <p class="rail-label">Net worth</p>
      <p class="review-fig">${money(now.net)}</p>
      <p>${was ? `${delta(now.net - was.net)} since ${esc(monthName(base.month))}` : 'Your first snapshot. Next time you’ll see what changed.'}</p>
    </div>
    ${changed.length ? `<h3 class="ci-sub">What moved</h3><table class="sheet sheet-tight"><tbody>
      ${changed.map(({ a, diff }) => `<tr><th scope="row">${esc(a.name)}</th><td class="num">${money(a.balance)}</td><td class="num">${diff == null ? '<span class="muted">new</span>' : kindOf(a) === 'liability' ? delta(-diff) : delta(diff)}</td></tr>`).join('')}
    </tbody></table>${changed.some((x) => x.diff != null && kindOf(x.a) === 'liability') ? '<p class="block-lede">For cards and loans, a gain means you owe less.</p>' : ''}` : ''}
    <h3 class="ci-sub">The month</h3>
    <dl class="ladder ladder-plain">
      <div><dt>Income received</dt><dd>${money(plan.incomeActual)} <span class="muted">of ${money(plan.incomePlanned)}</span></dd></div>
      <div><dt>Bills paid</dt><dd>${money(plan.fixedPaid)} <span class="muted">of ${money(plan.fixedPlanned)}</span></dd></div>
      <div><dt>Category spending</dt><dd>${money(plan.varActual)} <span class="muted">of ${money(plan.varPlanned)}</span></dd></div>
      <div><dt>Moved to savings</dt><dd>${money(plan.saveDone)} <span class="muted">of ${money(plan.savePlanned)}</span></dd></div>
    </dl>
    <div class="ci-save">
      <div class="field"><label for="ci-month">Save as the snapshot for</label>
        <select id="ci-month">${months.map((m) => `<option value="${m}">${esc(monthLabel(m))}</option>`).join('')}</select>
        <span class="hint">${d.snapshots.some((s) => s.month === d.month.key) ? 'A snapshot for this month exists; saving replaces it.' : 'One snapshot per month. Mid-month check-ins can be saved again later.'}</span></div>
      <div class="field"><label for="ci-note">Note</label><input id="ci-note" placeholder="Optional, e.g. “Bonus landed”"></div>
      <div class="field field-check"><input type="checkbox" id="ci-roll" ${stale ? 'checked' : ''}>
        <label for="ci-roll">Then start a fresh month</label>
        <span class="hint">Clears paid ticks, received income, and category totals. Bills, limits, and savings plans roll over.</span></div>
    </div>`;
}

function renderStep() {
  const s = STEPS[step];
  dlg.querySelector('.ci-steps').innerHTML = STEPS.map((x, i) =>
    `<li><button type="button" data-ci-go="${i}" ${i === step ? 'aria-current="step"' : ''}>${esc(x.title)}</button></li>`).join('');
  const b = dlg.querySelector('.ci-body');
  b.innerHTML = `<h3 class="ci-step-title">${esc(s.title)}</h3>${s.lede ? `<p class="lede">${s.lede}</p>` : ''}${body()}`;
  dlg.querySelector('[data-ci-back]').disabled = step === 0;
  dlg.querySelector('[data-ci-next]').textContent = step === STEPS.length - 1 ? 'Save snapshot' : 'Next';
  live();
  b.scrollTop = 0;
  const first = s.id === 'review' ? null : b.querySelector('input, select');
  (first || b).focus({ preventScroll: true });
}

function live() {
  const el = dlg.querySelector('.ci-live');
  const net = balanceSheet(draft.accounts).net;
  el.innerHTML = STEPS[step].id === 'review' ? '' : `Net worth as entered: <strong>${money(net)}</strong>`;
  const recon = dlg.querySelector('.ci-recon');
  if (recon) {
    const over = draft.accounts.map((a) => {
      const envs = draft.envelopes.filter((e) => e.parentId === a.id);
      return envs.length ? { a, free: a.balance - sum(envs, (e) => e.balance) } : null;
    }).filter(Boolean);
    recon.innerHTML = over.map(({ a, free }) => free < 0
      ? `<span class="is-loss">Envelopes in ${esc(a.name)} add up to ${money(-free)} more than its balance.</span>`
      : `${esc(a.name)}: ${money(free)} unassigned.`).join(' ');
  }
}

function setField(key, raw) {
  const [col, id, field] = key.split('|');
  const item = draft[col].find((x) => x.id === id);
  if (!item) return;
  item[field] = field === 'actual' && col === 'income' && String(raw).trim() === '' ? null : num(raw);
}

function onInput(e) {
  const t = e.target;
  if (t.dataset.ci) { setField(t.dataset.ci, t.value); live(); }
}
function onChange(e) {
  const t = e.target;
  if (t.dataset.ci) { setField(t.dataset.ci, t.value); t.value = t.value.trim() === '' ? '' : plain(num(t.value)); live(); }
  if (t.dataset.ciToggle) { draft.month[t.dataset.ciToggle][t.dataset.id] = t.checked; live(); }
}
function onKey(e) {
  if (e.key === 'Enter' && e.target.matches('input.cell-input')) {
    e.preventDefault();
    e.target.dispatchEvent(new Event('change', { bubbles: true }));
    const all = [...dlg.querySelectorAll('.ci-body input.cell-input')];
    const next = all[all.indexOf(e.target) + 1];
    (next || dlg.querySelector('[data-ci-next]')).focus();
    next?.select();
  }
}
function onClick(e) {
  const t = e.target.closest('button');
  if (!t) return;
  if (t.hasAttribute('data-ci-close')) dlg.close();
  else if (t.hasAttribute('data-ci-back')) { step = Math.max(0, step - 1); renderStep(); }
  else if (t.hasAttribute('data-ci-next')) { if (step === STEPS.length - 1) save(); else { step++; renderStep(); } }
  else if (t.dataset.ciGo) { step = Number(t.dataset.ciGo); renderStep(); }
  else if (t.dataset.ciFill === 'income') { draft.income.forEach((i) => { if (i.actual == null) i.actual = i.planned; }); renderStep(); }
  else if (t.dataset.ciFill === 'paid') { draft.fixed.forEach((f) => { draft.month.paid[f.id] = true; }); renderStep(); }
}

function save() {
  const month = dlg.querySelector('#ci-month').value;
  const note = dlg.querySelector('#ci-note').value.trim();
  const roll = dlg.querySelector('#ci-roll').checked;
  const snap = makeSnapshot(draft, month, note);
  const next = month < monthKey() ? monthKey() : addMonths(month, 1);
  const d = draft;
  store.update((s) => {
    for (const k of ['accounts', 'envelopes', 'income', 'fixed', 'variable']) s[k] = d[k];
    s.month = d.month;
    upsertSnapshot(s, snap);
    if (roll) startMonth(s, next);
  });
  dlg.close();
  toast(roll ? `Saved ${monthName(month)}. ${monthName(next)} is ready with bills and plans carried over.` : `Saved the ${monthName(month)} snapshot.`);
}
