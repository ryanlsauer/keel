import { esc, money, monthName, shortDate } from '../format.js';
import { safeToSpend, balanceSheet, scoped, baselineSnapshot, snapshotSheet } from '../calc.js';
import { delta } from '../ui.js';

export const NAV = [
  ['overview', 'Overview'], ['accounts', 'Accounts'], ['budget', 'Budget'],
  ['goals', 'Goals'], ['history', 'History'], ['settings', 'Settings'],
];

export function navLinks(view) {
  return NAV.map(([id, label]) => `<a href="#${id}" class="nav-link" ${view === id ? 'aria-current="page"' : ''}>${label}</a>`).join('');
}

export function scopeSwitch(state, scope) {
  if (!state.settings.household) return '';
  const opts = [['all', 'All'], ['A', state.settings.names.A || 'Me'], ['B', state.settings.names.B || 'Partner'], ['J', 'Joint']];
  return `<div class="scope" role="radiogroup" aria-label="Whose money to show">${opts.map(([v, l]) =>
    `<button type="button" role="radio" aria-checked="${scope === v}" data-act="scope" data-scope="${v}">${esc(l)}</button>`).join('')}</div>`;
}

export function rail({ state, scope, ui, cloud }) {
  const sts = safeToSpend(state, scope);
  const sheet = balanceSheet(scoped(state, scope).accounts);
  const base = baselineSnapshot(state);
  const change = base ? sheet.net - snapshotSheet(base, scope).net : null;
  const last = state.snapshots[state.snapshots.length - 1];
  const wide = window.matchMedia('(min-width: 900px)').matches;
  const short = sts.safe < 0;
  const noCash = sts.cashCount === 0;

  const row = (label, value, minus = true) => `<div><dt>${label}</dt><dd>${minus ? '\u2212\u2009' : ''}${money(value)}</dd></div>`;
  const ladder = noCash
    ? `<p class="sts-note">Mark an account as spendable cash (usually checking) to see this number. Edit the account and tick “Counts as spendable cash”.</p>`
    : `<details class="ladder-wrap" ${wide ? 'open' : ''}>
        <summary>How it’s figured</summary>
        <dl class="ladder">
          ${row('Spendable cash', sts.cash, false)}
          ${row('Bills still due', sts.bills)}
          ${row('Savings still to move', sts.savings)}
          ${sts.cardCount ? row('Cards paid in full', sts.cards) : ''}
          <div class="ladder-total"><dt>Safe to spend</dt><dd>${money(sts.safe)}</dd></div>
        </dl>
        <p class="sts-note">${short
          ? `Short by ${money(-sts.safe)} this month. Move money into checking, or push a savings transfer to next month.`
          : sts.variableLeft > 0 ? `Your spending categories have ${money(sts.variableLeft)} of budget left inside this.` : 'Spending categories are at or past their limits for the month.'}</p>
      </details>`;

  const sync = cloud.user
    ? `<span class="sync-dot is-${cloud.status}"></span>${cloud.status === 'error' ? 'Sync paused. Changes are kept on this device.' : cloud.status === 'saving' ? 'Saving…' : 'Synced'}`
    : `<span class="sync-dot is-local"></span>Saved in this browser`;

  return `
    <div class="rail-inner">
      <div class="rail-top">
        <a class="brand" href="#overview" aria-label="Keel overview">Keel</a>
        ${scopeSwitch(state, scope)}
      </div>
      <section class="sts ${short ? 'is-short' : ''}" aria-labelledby="sts-h">
        <h2 id="sts-h" class="rail-label">Safe to spend${scope !== 'all' && state.settings.household ? ` <span class="rail-scope">(${esc(scope === 'J' ? 'joint' : state.settings.names[scope])})</span>` : ''}</h2>
        <p class="sts-figure">${noCash ? '—' : money(sts.safe)}</p>
        ${ladder}
      </section>
      <section class="nw" aria-labelledby="nw-h">
        <h2 id="nw-h" class="rail-label">Net worth</h2>
        <p class="nw-figure">${money(sheet.net)}</p>
        <p class="nw-change">${change == null ? 'Change appears after your first check-in.' : `${delta(change)} since ${esc(monthName(base.month))}`}</p>
      </section>
      <div class="checkin-cta">
        <button type="button" class="btn-checkin" data-act="checkin">Start monthly check-in</button>
        <p class="rail-meta">${last ? `Last saved ${esc(shortDate(last.savedAt))}` : 'Takes about a minute once accounts are in.'}</p>
      </div>
      <nav class="rail-nav" aria-label="Sections">${navLinks(ui.view)}</nav>
      <p class="sync">${sync}</p>
    </div>`;
}
