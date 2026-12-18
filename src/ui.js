// Dialog forms, confirmations, toasts, and small HTML pieces.
import { esc, plain, num, money } from './format.js';

/* ---------- Toast ---------- */
let toastTimer;
export function toast(msg) {
  const el = document.getElementById('toast');
  el.textContent = msg;
  el.classList.add('is-on');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('is-on'), 3200);
}

/* ---------- Form dialog ----------
 field: { name, label, type: text|money|number|select|checkbox|textarea|email, options:[[value,label]],
          hint, required, when: { field, in: [...] }, min, max } */
function fieldHtml(f, v) {
  const id = `f-${f.name}`;
  const hint = f.hint ? `<span class="hint" id="${id}-h">${esc(f.hint)}</span>` : '';
  const desc = f.hint ? `aria-describedby="${id}-h"` : '';
  const when = f.when ? `data-when="${esc(f.when.field)}" data-when-in="${esc(f.when.in.join('|'))}"` : '';
  if (f.type === 'checkbox') {
    return `<div class="field field-check" ${when}><input type="checkbox" id="${id}" name="${f.name}" ${v ? 'checked' : ''} ${desc}><label for="${id}">${esc(f.label)}</label>${hint}</div>`;
  }
  let input;
  if (f.type === 'select') {
    input = `<select id="${id}" name="${f.name}" ${desc}>${f.options.map(([val, lab]) => `<option value="${esc(val)}" ${String(val) === String(v) ? 'selected' : ''}>${esc(lab)}</option>`).join('')}</select>`;
  } else if (f.type === 'textarea') {
    input = `<textarea id="${id}" name="${f.name}" rows="3" ${desc}>${esc(v ?? '')}</textarea>`;
  } else if (f.type === 'money') {
    input = `<input id="${id}" name="${f.name}" class="num" type="text" inputmode="decimal" autocomplete="off" value="${esc(plain(v))}" ${desc} ${f.required ? 'required' : ''}>`;
  } else if (f.type === 'number') {
    input = `<input id="${id}" name="${f.name}" class="num" type="number" inputmode="numeric" ${f.min != null ? `min="${f.min}"` : ''} ${f.max != null ? `max="${f.max}"` : ''} value="${esc(v ?? '')}" ${desc}>`;
  } else {
    input = `<input id="${id}" name="${f.name}" type="${f.type || 'text'}" autocomplete="off" value="${esc(v ?? '')}" ${desc} ${f.required ? 'required' : ''}>`;
  }
  return `<div class="field" ${when}><label for="${id}">${esc(f.label)}</label>${input}${hint}</div>`;
}

export function openForm({ title, intro = '', fields = [], values = {}, submitLabel = 'Save', onSubmit, onDelete, deleteLabel = 'Delete', danger = false }) {
  const dlg = document.getElementById('dlg');
  dlg.innerHTML = `
    <form class="form" novalidate>
      <h2 class="form-title">${esc(title)}</h2>
      ${intro ? `<p class="form-intro">${intro}</p>` : ''}
      ${fields.map((f) => fieldHtml(f, values[f.name])).join('')}
      <p class="form-error" role="alert" hidden></p>
      <div class="form-actions">
        ${onDelete ? `<button type="button" class="btn-text is-danger" data-del>${esc(deleteLabel)}</button>` : ''}
        <span class="grow"></span>
        <button type="button" class="btn-text" data-cancel>Cancel</button>
        <button type="submit" class="btn ${danger ? 'is-danger' : ''}">${esc(submitLabel)}</button>
      </div>
    </form>`;
  const form = dlg.querySelector('form');
  const err = dlg.querySelector('.form-error');

  const syncWhen = () => {
    dlg.querySelectorAll('[data-when]').forEach((el) => {
      const ctl = form.elements[el.dataset.when];
      el.hidden = !(ctl && el.dataset.whenIn.split('|').includes(ctl.value));
    });
  };
  form.addEventListener('change', syncWhen);
  syncWhen();

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const out = {};
    for (const f of fields) {
      const el = form.elements[f.name];
      if (!el) continue;
      if (f.type === 'checkbox') out[f.name] = el.checked;
      else if (f.type === 'money') out[f.name] = el.value.trim() === '' ? (f.nullable ? null : 0) : num(el.value);
      else if (f.type === 'number') out[f.name] = el.value === '' ? null : Number(el.value);
      else out[f.name] = el.value.trim();
      if (f.required && (out[f.name] === '' || out[f.name] == null)) {
        err.textContent = `Add ${f.label.toLowerCase()} to continue.`;
        err.hidden = false;
        el.focus();
        return;
      }
    }
    try {
      const res = await onSubmit?.(out);
      if (res === false) return;
      dlg.close();
    } catch (ex) {
      err.textContent = ex.message || String(ex);
      err.hidden = false;
    }
  });
  dlg.querySelector('[data-cancel]').onclick = () => dlg.close();
  const del = dlg.querySelector('[data-del]');
  if (del) del.onclick = () => { onDelete(); dlg.close(); };
  dlg.showModal();
  const first = form.querySelector('input:not([type=checkbox]), select, textarea');
  (first || form.querySelector('button[type=submit]')).focus();
}

export function confirmDialog({ title, body, confirmLabel = 'Confirm', danger = false, onConfirm }) {
  openForm({ title, intro: body, submitLabel: confirmLabel, danger, onSubmit: onConfirm });
}

/* ---------- Pieces ---------- */
export function meter(value, max, { label = '', over = false, marker = null } = {}) {
  const pct = max > 0 ? Math.max(0, Math.min(1, value / max)) : 0;
  return `<div class="meter ${over ? 'is-over' : ''}" role="img" aria-label="${esc(label)}"><span style="width:${(pct * 100).toFixed(1)}%"></span>${marker != null ? `<i style="left:${(Math.min(1, marker) * 100).toFixed(1)}%"></i>` : ''}</div>`;
}

export function moneyInput(key, value, label, { placeholder = '' } = {}) {
  return `<input class="cell-input" type="text" inputmode="decimal" autocomplete="off" data-edit="${esc(key)}" data-fkey="${esc(key)}" aria-label="${esc(label)}" value="${esc(plain(value))}" placeholder="${esc(placeholder)}">`;
}

export const delta = (n, opts = {}) => {
  const cls = Math.round(n) > 0 ? 'is-gain' : Math.round(n) < 0 ? 'is-loss' : 'is-flat';
  return `<span class="delta ${cls}">${money(n, { sign: true, ...opts })}</span>`;
};
