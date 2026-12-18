import { esc, money, monthLabel } from '../format.js';
import { goals as goalList, milestoneRows } from '../calc.js';
import { meter } from '../ui.js';
import { head, ownerTag, editBtn, emptyBlock } from './common.js';

function when(eta, pace) {
  if (eta.reached) return '<strong class="is-gain">Reached</strong>';
  if (eta.month) {
    const basis = pace.basis === 'recent' ? `at your recent pace of ${money(pace.rate)} a month` : `at the planned ${money(pace.rate)} a month`;
    return `Around <strong>${esc(monthLabel(eta.month))}</strong>, ${basis}`;
  }
  if (eta.tooFar) return 'More than 50 years out at the current pace';
  return pace.basis === 'flat' ? 'Not growing lately. Set a monthly amount to see a date.' : 'Set a monthly amount to see a date.';
}

export function goals({ state, scope }) {
  const g = goalList(state, scope);
  const ms = milestoneRows(state, scope);
  let html = head('Goals', 'Dates are estimates from your last few snapshots, or from the monthly amount you planned when there’s no history yet.');

  html += `<section class="block" aria-labelledby="sg-h"><h2 id="sg-h" class="block-title">Savings goals</h2>`;
  html += g.length ? `<ul class="goals">${g.map((x) => `<li class="goal">
      <div class="goal-head"><h3 class="goal-name">${esc(x.name)} ${ownerTag(state, x.owner)}</h3>${editBtn(x.kind === 'envelope' ? 'edit-envelope' : 'edit-account', x.id, x.name)}</div>
      <p class="goal-where">${x.kind === 'envelope' ? `Envelope inside ${esc(x.where || 'an account')}` : 'Dedicated account'}</p>
      <p class="goal-fig"><strong>${money(x.balance)}</strong> of ${money(x.target)}<span class="goal-pct">${Math.round(x.pct * 100)}%</span></p>
      ${meter(x.balance, x.target, { label: `${x.name} ${Math.round(x.pct * 100)} percent` })}
      <p class="goal-when">${when(x.eta, x.pace)}</p>
    </li>`).join('')}</ul>`
    : emptyBlock('Give any savings account or envelope a target and it shows up here with a projected date.', '<button type="button" class="btn-text" data-act="add-envelope">Add an envelope</button>');
  if (g.length) html += `<button type="button" class="btn-text" data-act="add-envelope">Add an envelope</button>`;
  html += `</section>`;

  html += `<section class="block" aria-labelledby="ms-h"><h2 id="ms-h" class="block-title">Net worth milestones</h2>`;
  if (ms.length) {
    const net = ms[0].net;
    const rate = ms[0].rate;
    html += `<p class="block-lede">Net worth is ${money(net)} now${rate != null ? `, moving about ${money(rate, { sign: true })} a month over recent snapshots` : ''}.</p>
    <ul class="goals">${ms.map((m) => `<li class="goal">
      <div class="goal-head"><h3 class="goal-name">${esc(m.label)}</h3>${editBtn('edit-milestone', m.id, m.label)}</div>
      <p class="goal-fig"><strong>${money(m.amount)}</strong><span class="goal-pct">${Math.round(m.pct * 100)}%</span></p>
      ${meter(Math.max(0, net), m.amount, { label: `${m.label} ${Math.round(m.pct * 100)} percent` })}
      <p class="goal-when">${m.eta.reached ? '<strong class="is-gain">Reached</strong>' : m.eta.month ? `Around <strong>${esc(monthLabel(m.eta.month))}</strong>` : rate == null ? 'A date appears after two check-ins.' : 'Not moving toward this lately.'}</p>
    </li>`).join('')}</ul>`;
  } else {
    html += `<p class="empty">Milestones mark net worth points worth noticing, like reaching zero after debt or your first 50k.</p>`;
  }
  html += `<button type="button" class="btn-text" data-act="add-milestone">Add a milestone</button></section>`;
  return html;
}
