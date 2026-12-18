import { esc, money, ordinal } from '../format.js';
import { scoped, monthPlan, sum } from '../calc.js';
import { moneyInput, meter } from '../ui.js';
import { head, ownerTag, editBtn } from './common.js';

export function budget({ state, scope }) {
  const s = scoped(state, scope);
  const p = monthPlan(state, scope);
  const paid = state.month.paid;
  let html = head('Budget', 'Fixed bills repeat every month on their own. Spending is one total per category; update it when you check in.',
    `<button type="button" class="btn-text" data-act="csv">Tally a bank CSV</button>`);

  // Income
  html += `<section class="block" aria-labelledby="inc-h">
    <h2 id="inc-h" class="block-title">Income</h2>
    ${s.income.length ? `<div class="table-scroll"><table class="sheet">
      <colgroup><col><col class="c-num"><col class="c-num"><col class="c-act"></colgroup>
      <thead><tr><th scope="col">Source</th><th scope="col" class="num">Expected</th><th scope="col" class="num">Received</th><th scope="col"><span class="sr-only">Edit</span></th></tr></thead>
      <tbody>${s.income.map((i) => `<tr><th scope="row">${esc(i.name)} ${ownerTag(state, i.owner)}</th>
        <td class="num">${moneyInput(`income|${i.id}|planned`, i.planned, `${i.name} expected`)}</td>
        <td class="num">${moneyInput(`income|${i.id}|actual`, i.actual, `${i.name} received`, { placeholder: 'Not yet' })}</td>
        <td class="act">${editBtn('edit-income', i.id, i.name)}</td></tr>`).join('')}</tbody>
      <tfoot><tr><th scope="row">Total</th><td class="num">${money(p.incomePlanned)}</td><td class="num">${money(p.incomeActual)}</td><td></td></tr></tfoot>
    </table></div>` : '<p class="empty">No income yet. Add each paycheck or source as a monthly take-home amount.</p>'}
    <button type="button" class="btn-text" data-act="add-income">Add income</button>
  </section>`;

  // Fixed
  const fixed = [...s.fixed].sort((a, b) => (a.dueDay || 99) - (b.dueDay || 99));
  html += `<section class="block" aria-labelledby="fix-h">
    <h2 id="fix-h" class="block-title">Fixed bills <span class="block-sum">${money(p.fixedPaid)} of ${money(p.fixedPlanned)} paid</span></h2>
    ${fixed.length ? `<div class="table-scroll"><table class="sheet">
      <colgroup><col><col class="c-due"><col class="c-num"><col class="c-paid"><col class="c-act"></colgroup>
      <thead><tr><th scope="col">Bill</th><th scope="col">Due</th><th scope="col" class="num">Amount</th><th scope="col">Paid</th><th scope="col"><span class="sr-only">Edit</span></th></tr></thead>
      <tbody>${fixed.map((f) => `<tr class="${paid[f.id] ? 'is-done' : ''}"><th scope="row">${esc(f.name)} ${ownerTag(state, f.owner)}</th>
        <td class="due">${f.dueDay ? ordinal(f.dueDay) : ''}</td>
        <td class="num">${moneyInput(`fixed|${f.id}|amount`, f.amount, `${f.name} amount`)}</td>
        <td class="chk"><input type="checkbox" data-toggle="paid" data-id="${f.id}" data-fkey="bpaid-${f.id}" aria-label="${esc(f.name)} paid this month" ${paid[f.id] ? 'checked' : ''}></td>
        <td class="act">${editBtn('edit-fixed', f.id, f.name)}</td></tr>`).join('')}</tbody>
    </table></div>` : '<p class="empty">No fixed bills yet. Rent, utilities, insurance, and subscriptions go here once and repeat each month.</p>'}
    <button type="button" class="btn-text" data-act="add-fixed">Add a bill</button>
  </section>`;

  // Variable
  html += `<section class="block" aria-labelledby="var-h">
    <h2 id="var-h" class="block-title">Spending categories <span class="block-sum">${money(p.varActual)} of ${money(p.varPlanned)}</span></h2>
    ${s.variable.length ? `<div class="table-scroll"><table class="sheet sheet-var">
      <colgroup><col><col class="c-num"><col class="c-num"><col class="c-bar"><col class="c-act"></colgroup>
      <thead><tr><th scope="col">Category</th><th scope="col" class="num">Limit</th><th scope="col" class="num">Spent</th><th scope="col">Left</th><th scope="col"><span class="sr-only">Edit</span></th></tr></thead>
      <tbody>${s.variable.map((v) => {
        const left = (v.limit || 0) - (v.actual || 0);
        return `<tr><th scope="row">${esc(v.name)} ${ownerTag(state, v.owner)}</th>
        <td class="num">${moneyInput(`variable|${v.id}|limit`, v.limit, `${v.name} limit`)}</td>
        <td class="num">${moneyInput(`variable|${v.id}|actual`, v.actual, `${v.name} spent`)}</td>
        <td><div class="bar-cell">${meter(v.actual, Math.max(v.limit, v.actual), { label: `${v.name} spent ${money(v.actual)} of ${money(v.limit)}`, over: left < 0 })}<span class="bar-num ${left < 0 ? 'is-loss' : ''}">${left < 0 ? `${money(-left)} over` : `${money(left)} left`}</span></div></td>
        <td class="act">${editBtn('edit-variable', v.id, v.name)}</td></tr>`;
      }).join('')}</tbody>
    </table></div>` : '<p class="empty">No categories yet. Groceries, dining out, and getting around are a good start.</p>'}
    <button type="button" class="btn-text" data-act="add-variable">Add a category</button>
  </section>`;

  const net = p.incomePlanned - p.fixedPlanned - p.varPlanned - p.savePlanned;
  html += `<section class="block" aria-labelledby="bal-h">
    <h2 id="bal-h" class="block-title">Does the plan balance?</h2>
    <dl class="ladder ladder-plain">
      <div><dt>Expected income</dt><dd>${money(p.incomePlanned)}</dd></div>
      <div><dt>Fixed bills</dt><dd>\u2212\u2009${money(p.fixedPlanned)}</dd></div>
      <div><dt>Spending limits</dt><dd>\u2212\u2009${money(p.varPlanned)}</dd></div>
      <div><dt>Planned savings</dt><dd>\u2212\u2009${money(p.savePlanned)}</dd></div>
      <div class="ladder-total ${net < 0 ? 'is-loss' : ''}"><dt>${net < 0 ? 'Planned beyond income' : 'Unplanned each month'}</dt><dd>${money(Math.abs(net))}</dd></div>
    </dl>
    <p class="block-lede">${net < 0 ? 'The plan spends more than comes in. Trim a limit or a savings amount, or check that every paycheck is listed.' : net > 0 ? 'Room to raise a savings amount, or leave it as breathing room.' : 'Every dollar has a job.'}</p>
  </section>`;
  return html;
}
