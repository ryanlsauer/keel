import { esc, money, monthLabel, monthName, monthKey, ordinal } from '../format.js';
import { monthPlan, safeToSpend, netWorthSeries, goals, milestoneRows, contributions, scoped } from '../calc.js';
import { meter } from '../ui.js';
import { lineChart } from '../charts.js';
import { head, ownerTag, emptyBlock, ownerName } from './common.js';

function compare(title, actual, planned, note, { spend = false } = {}) {
  const over = spend && actual > planned && planned > 0;
  return `<div class="cmp">
    <h3 class="cmp-title">${title}</h3>
    <p class="cmp-fig"><strong>${money(actual)}</strong> <span>of ${money(planned)} ${spend ? 'planned' : 'expected'}</span></p>
    ${meter(actual, Math.max(planned, actual), { label: `${title}: ${money(actual)} of ${money(planned)}`, over })}
    ${note ? `<p class="cmp-note">${note}</p>` : ''}
  </div>`;
}

export function overview({ state, scope }) {
  const today = new Date().getDate();
  const plan = monthPlan(state, scope);
  const sts = safeToSpend(state, scope);
  const s = scoped(state, scope);
  const stale = state.month.key < monthKey();
  const left = sts.billsLeft.length + sts.transfersLeft.length;

  const lede = state.accounts.length
    ? (left ? `${sts.billsLeft.length} bill${sts.billsLeft.length === 1 ? '' : 's'} and ${sts.transfersLeft.length} savings transfer${sts.transfersLeft.length === 1 ? '' : 's'} still to go this month.` : 'Every bill and transfer for this month is done.')
    : '';

  let html = head(monthLabel(state.month.key), lede);

  if (state.meta.sample) {
    html += `<div class="notice"><p>These are sample numbers so you can try things out. Nothing here is real.</p><button type="button" class="btn-text" data-act="clear-sample">Clear sample and start mine</button></div>`;
  }
  if (stale) {
    html += `<div class="notice is-warm"><p>${esc(monthName(monthKey()))} has started. A check-in saves ${esc(monthName(state.month.key))} as a snapshot and rolls your bills and plans forward.</p><button type="button" class="btn" data-act="checkin">Start check-in</button></div>`;
  }
  if (!state.accounts.length) {
    return html + emptyBlock('Start with the accounts you check most: checking, savings, a card. Balances only, no bank logins.', '<button type="button" class="btn" data-act="add-account">Add an account</button>');
  }

  const missing = plan.incomeMissing.map((i) => state.settings.household ? `${ownerName(state, i.owner)}’s ${i.name.toLowerCase()}` : i.name);
  html += `<section class="block" aria-labelledby="plan-h">
    <h2 id="plan-h" class="block-title">The month against the plan</h2>
    <div class="cmp-grid">
      ${compare('Income', plan.incomeActual, plan.incomePlanned, missing.length ? `Not entered yet: ${esc(missing.join(', '))}.` : '')}
      ${compare('Spending', plan.fixedPaid + plan.varActual, plan.fixedPlanned + plan.varPlanned, `${money(plan.fixedPaid)} in bills paid, ${money(plan.varActual)} in categories.`, { spend: true })}
      ${compare('Saving', plan.saveDone, plan.savePlanned, plan.savePlanned ? '' : 'Add a monthly amount to an envelope or savings account to plan transfers.')}
    </div>
  </section>`;

  const bills = sts.billsLeft.map((f) => {
    const late = f.dueDay && f.dueDay < today && !stale;
    return `<li class="todo ${late ? 'is-late' : ''}">
      <input type="checkbox" id="paid-${f.id}" data-toggle="paid" data-id="${f.id}" data-fkey="paid-${f.id}">
      <label for="paid-${f.id}"><span class="todo-name">${esc(f.name)} ${ownerTag(state, f.owner)}</span>
      <span class="todo-meta">${f.dueDay ? (late ? `Due date (${ordinal(f.dueDay)}) passed. Tick it if it went out.` : `Due the ${ordinal(f.dueDay)}`) : 'No due date'}</span></label>
      <span class="todo-amt">${money(f.amount)}</span></li>`;
  }).join('');
  const moves = sts.transfersLeft.map((t) => `<li class="todo">
      <input type="checkbox" id="fund-${t.id}" data-toggle="funded" data-id="${t.id}" data-fkey="fund-${t.id}">
      <label for="fund-${t.id}"><span class="todo-name">${esc(t.name)} ${ownerTag(state, t.owner)}</span>
      <span class="todo-meta">${t.where ? `Envelope in ${esc(t.where)}` : 'Savings account'}</span></label>
      <span class="todo-amt">${money(t.amount)}</span></li>`).join('');

  html += `<section class="block two-up">
    <div aria-labelledby="pay-h">
      <h2 id="pay-h" class="block-title">Still to pay <span class="block-sum">${money(sts.bills)}</span></h2>
      ${bills ? `<ul class="todos">${bills}</ul>` : `<p class="empty">${s.fixed.length ? 'All fixed bills are paid for the month.' : 'No fixed bills yet. Add rent, utilities, and subscriptions under Budget.'}</p>`}
    </div>
    <div aria-labelledby="move-h">
      <h2 id="move-h" class="block-title">Still to move to savings <span class="block-sum">${money(sts.savings)}</span></h2>
      ${moves ? `<ul class="todos">${moves}</ul>` : `<p class="empty">${plan.savePlanned ? 'Every planned transfer is done.' : 'No planned transfers yet.'}</p>`}
    </div>
  </section>`;

  const series = netWorthSeries(state, scope);
  html += `<section class="block" aria-labelledby="nwc-h">
    <h2 id="nwc-h" class="block-title">Net worth over time</h2>
    ${lineChart(series, { label: 'Net worth by month' })}
  </section>`;

  const g = goals(state, scope).filter((x) => !x.eta.reached).sort((a, b) => (a.eta.months ?? 999) - (b.eta.months ?? 999)).slice(0, 3);
  const ms = milestoneRows(state, scope).find((m) => !m.eta.reached);
  if (g.length || ms) {
    html += `<section class="block" aria-labelledby="next-h">
      <h2 id="next-h" class="block-title">Coming up</h2>
      <ul class="goal-mini">
        ${g.map((x) => `<li><span class="gm-name">${esc(x.name)}</span>${meter(x.balance, x.target, { label: `${x.name} ${Math.round(x.pct * 100)}%` })}<span class="gm-when">${x.eta.month ? `around ${esc(monthLabel(x.eta.month, true))}` : 'no date yet'}</span></li>`).join('')}
        ${ms ? `<li><span class="gm-name">${esc(ms.label)}</span>${meter(Math.max(0, ms.net), ms.amount, { label: `${ms.label} ${Math.round(ms.pct * 100)}%` })}<span class="gm-when">${ms.eta.month ? `around ${esc(monthLabel(ms.eta.month, true))}` : 'no date yet'}</span></li>` : ''}
      </ul>
      <a class="link" href="#goals">All goals and milestones</a>
    </section>`;
  }

  if (state.settings.household && scope === 'all') {
    const c = contributions(state);
    const col = (k) => {
      const p = c[k];
      return `<tr><th scope="row">${esc(ownerName(state, k))}</th><td class="num">${money(p.income)}</td><td class="num">${money(p.personal)}</td><td class="num">${money(p.joint)}<span class="cell-sub">${Math.round(p.share * 100)}% share</span></td><td class="num ${p.left < 0 ? 'is-loss' : ''}">${money(p.left)}</td></tr>`;
    };
    html += `<section class="block" aria-labelledby="split-h">
      <h2 id="split-h" class="block-title">Who carries what</h2>
      <p class="block-lede">Joint bills, joint categories and joint savings come to ${money(c.jointTotal)} a month, split ${state.settings.split === 'income' ? 'by share of income' : 'evenly'}. Change the split in Settings.</p>
      <div class="table-scroll"><table class="sheet">
        <thead><tr><th scope="col">Person</th><th scope="col" class="num">Income</th><th scope="col" class="num">Personal plan</th><th scope="col" class="num">Joint share</th><th scope="col" class="num">Left over</th></tr></thead>
        <tbody>${col('A')}${col('B')}</tbody>
      </table></div>
    </section>`;
  }
  return html;
}
