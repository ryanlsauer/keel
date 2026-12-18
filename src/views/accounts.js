import { esc, money } from '../format.js';
import { TYPE_INFO, TYPE_ORDER, kindOf } from '../state.js';
import { scoped, balanceSheet, sum } from '../calc.js';
import { moneyInput } from '../ui.js';
import { head, ownerTag, editBtn, emptyBlock } from './common.js';

function envelopeRows(state, a) {
  const envs = state.envelopes.filter((e) => e.parentId === a.id);
  if (!envs.length) return '';
  const allocated = sum(envs, (e) => e.balance);
  const free = a.balance - allocated;
  const total = Math.max(a.balance, allocated) || 1;
  const segs = envs.map((e, i) => `<span class="seg seg-${i % 5}" style="width:${(Math.max(0, e.balance) / total * 100).toFixed(2)}%" title="${esc(e.name)} ${esc(money(e.balance))}"></span>`).join('')
    + (free > 0 ? `<span class="seg seg-free" style="width:${(free / total * 100).toFixed(2)}%" title="Unassigned ${esc(money(free))}"></span>` : '');
  return `
    <tr class="env-bar-row"><td colspan="3"><div class="segbar" role="img" aria-label="${esc(a.name)}: ${envs.map((e) => `${e.name} ${money(e.balance)}`).join(', ')}, unassigned ${money(free)}">${segs}</div></td></tr>
    ${envs.map((e, i) => `<tr class="env-row">
      <th scope="row"><span class="env-name"><span class="swatch seg-${i % 5}" aria-hidden="true"></span>${esc(e.name)}</span>
        <span class="row-sub">${e.target ? `${money(e.balance)} of ${money(e.target)} target` : 'Envelope'}${e.monthly ? `, ${money(e.monthly)} a month` : ''}</span></th>
      <td class="num">${moneyInput(`envelopes|${e.id}|balance`, e.balance, `${e.name} envelope balance`)}</td>
      <td class="act">${editBtn('edit-envelope', e.id, e.name)}</td></tr>`).join('')}
    <tr class="env-row env-free ${free < 0 ? 'is-loss' : ''}">
      <th scope="row"><span class="env-name"><span class="swatch seg-free" aria-hidden="true"></span>Unassigned</span>
        <span class="row-sub">${free < 0 ? `Envelopes add up to ${money(-free)} more than the account holds. Lower an envelope or update the balance.` : 'Part of the balance not set aside for anything'}</span></th>
      <td class="num"><span class="cell-static">${money(free)}</span></td><td></td></tr>`;
}

function group(state, list, title, kind) {
  if (!list.length) return '';
  const byType = TYPE_ORDER.filter((t) => TYPE_INFO[t].kind === kind)
    .map((t) => [t, list.filter((a) => a.type === t)]).filter(([, l]) => l.length);
  const total = sum(list, (a) => a.balance);
  return `<section class="block" aria-labelledby="g-${kind}">
    <h2 id="g-${kind}" class="block-title">${title} <span class="block-sum">${money(total)}</span></h2>
    <div class="table-scroll"><table class="sheet sheet-accounts">
      <colgroup><col><col class="c-num"><col class="c-act"></colgroup>
      <thead class="sr-only"><tr><th>Account</th><th>Balance</th><th>Edit</th></tr></thead>
      ${byType.map(([t, accts]) => `<tbody>
        <tr class="type-row"><th colspan="3" scope="rowgroup">${esc(TYPE_INFO[t].label)}</th></tr>
        ${accts.map((a) => `<tr class="acct-row">
          <th scope="row"><span class="acct-name">${esc(a.name)} ${ownerTag(state, a.owner)}</span>
            <span class="row-sub">${[a.spendable ? 'Spendable cash' : '', a.payInFull ? 'Paid in full monthly' : '', a.target ? `Goal: ${money(a.target)}` : '', a.monthly ? `${money(a.monthly)} a month` : '', a.note ? esc(a.note) : ''].filter(Boolean).join(', ')}</span></th>
          <td class="num">${moneyInput(`accounts|${a.id}|balance`, a.balance, `${a.name} balance`)}</td>
          <td class="act">${editBtn('edit-account', a.id, a.name)}</td></tr>
          ${envelopeRows(state, a)}`).join('')}
      </tbody>`).join('')}
    </table></div>
  </section>`;
}

export function accounts({ state, scope }) {
  const s = scoped(state, scope);
  const sheet = balanceSheet(s.accounts);
  const actions = `<button type="button" class="btn" data-act="add-account">Add account</button>
    <button type="button" class="btn-text" data-act="add-envelope">Add envelope</button>`;
  let html = head('Accounts', 'Type a new balance and press Enter or Tab. Investments are one total per account; no tickers needed.', actions);
  if (!state.accounts.length) {
    return html + emptyBlock('No accounts yet. Add checking first, then savings, retirement, and anything you owe.', '<button type="button" class="btn" data-act="add-account">Add an account</button>');
  }
  if (!s.accounts.length) return html + emptyBlock('Nothing is tagged to this person yet. Switch to All, or tag an account from its edit button.');
  html += `<dl class="totals">
    <div><dt>What you have</dt><dd>${money(sheet.assets)}</dd></div>
    <div><dt>What you owe</dt><dd>${money(sheet.liabilities)}</dd></div>
    <div class="totals-net"><dt>Net worth</dt><dd>${money(sheet.net)}</dd></div>
  </dl>`;
  html += group(state, s.accounts.filter((a) => kindOf(a) === 'asset'), 'What you have', 'asset');
  html += group(state, s.accounts.filter((a) => kindOf(a) === 'liability'), 'What you owe', 'liability');
  if (!state.envelopes.length) {
    html += `<p class="aside">Want to split one savings account into Travel, Rainy day, and so on without opening new accounts? <button type="button" class="btn-link" data-act="add-envelope">Add a savings envelope</button>.</p>`;
  }
  return html;
}
