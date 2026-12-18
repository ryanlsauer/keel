import { esc, money, monthLabel, shortDate } from '../format.js';
import { netWorthSeries, snapshotSheet, snapshotFlows, inScope } from '../calc.js';
import { lineChart } from '../charts.js';
import { delta } from '../ui.js';
import { head, ownerTag } from './common.js';
import { kindOf } from '../state.js';

export function history({ state, scope }) {
  const snaps = [...state.snapshots].reverse();
  let html = head('History', 'Each check-in saves one snapshot per month. Saving the same month again replaces it.',
    `<button type="button" class="btn-text" data-act="export-json">Back up (JSON)</button>
     <button type="button" class="btn-text" data-act="export-csv">Snapshots as CSV</button>
     <button type="button" class="btn-text" data-act="import-json">Restore a backup</button>`);

  html += `<section class="block" aria-labelledby="hc-h"><h2 id="hc-h" class="block-title">Net worth by month</h2>${lineChart(netWorthSeries(state, scope), { height: 240, label: 'Net worth by month' })}</section>`;

  if (!snaps.length) {
    return html + `<p class="empty">No snapshots yet. Your first check-in saves one.</p>`;
  }
  html += `<section class="block" aria-labelledby="hl-h"><h2 id="hl-h" class="block-title">Snapshots</h2>
    <div class="snap-head" aria-hidden="true"><span>Month</span><span>Net worth</span><span>Change</span><span>Income</span><span>Spent</span></div>
    <div class="snaps">`;
  snaps.forEach((snap, i) => {
    const sh = snapshotSheet(snap, scope);
    const prev = snaps[i + 1];
    const ch = prev ? sh.net - snapshotSheet(prev, scope).net : null;
    const fl = snapshotFlows(snap, scope);
    const accts = snap.accounts.filter((a) => inScope(scope, a.owner));
    html += `<details class="snap">
      <summary>
        <span class="s-month">${esc(monthLabel(snap.month))}</span>
        <span class="s-net num">${money(sh.net)}</span>
        <span class="s-ch num">${ch == null ? '' : delta(ch)}</span>
        <span class="s-in num"><span class="s-lab">Income </span>${money(fl.incomeActual)}</span>
        <span class="s-out num"><span class="s-lab">Spent </span>${money(fl.spendActual)}</span>
      </summary>
      <div class="snap-body">
        <p class="snap-meta">Saved ${esc(shortDate(snap.savedAt))}.${snap.note ? ` ${esc(snap.note)}` : ''}</p>
        <div class="snap-cols">
          <table class="sheet sheet-tight"><caption>Balances</caption><tbody>
            ${accts.map((a) => `<tr><th scope="row">${esc(a.name)} ${ownerTag(state, a.owner)}</th><td class="num">${kindOf(a) === 'liability' ? '\u2212' : ''}${money(a.balance)}</td></tr>`).join('')}
            <tr class="row-total"><th scope="row">Assets</th><td class="num">${money(sh.assets)}</td></tr>
            <tr class="row-total"><th scope="row">Liabilities</th><td class="num">\u2212${money(sh.liabilities)}</td></tr>
          </tbody></table>
          <table class="sheet sheet-tight"><caption>The month</caption>
            <thead><tr><th></th><th scope="col" class="num">Plan</th><th scope="col" class="num">Actual</th></tr></thead><tbody>
            <tr><th scope="row">Income</th><td class="num">${money(fl.incomePlanned)}</td><td class="num">${money(fl.incomeActual)}</td></tr>
            <tr><th scope="row">Spending</th><td class="num">${money(fl.spendPlanned)}</td><td class="num">${money(fl.spendActual)}</td></tr>
            <tr><th scope="row">Saving</th><td class="num">${money(fl.savePlanned)}</td><td class="num">${money(fl.saveDone)}</td></tr>
          </tbody></table>
        </div>
        <button type="button" class="btn-text is-danger" data-act="delete-snapshot" data-id="${esc(snap.month)}">Delete this snapshot</button>
      </div>
    </details>`;
  });
  html += `</div></section>`;
  return html;
}
