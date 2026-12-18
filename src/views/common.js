import { esc } from '../format.js';

export const ownerName = (state, o) => (o === 'J' ? 'Joint' : state.settings.names[o] || (o === 'B' ? 'Partner' : 'Me'));
export const ownerTag = (state, o) => (state.settings.household
  ? `<span class="owner owner-${esc(o || 'A')}">${esc(ownerName(state, o || 'A'))}</span>` : '');

export const scopeLabel = (state, scope) => (scope === 'all' ? 'the household' : scope === 'J' ? 'joint money' : ownerName(state, scope));

export function head(title, lede = '', actions = '') {
  return `<header class="view-head"><div><h1 class="view-title" tabindex="-1">${esc(title)}</h1>${lede ? `<p class="lede">${lede}</p>` : ''}</div>${actions ? `<div class="head-actions">${actions}</div>` : ''}</header>`;
}

export const editBtn = (act, id, name) => `<button type="button" class="btn-icon" data-act="${act}" data-id="${esc(id)}" data-fkey="${act}-${esc(id)}" aria-label="Edit ${esc(name)}" title="Edit"><svg viewBox="0 0 16 16" aria-hidden="true"><path d="M11.5 2.5l2 2L6 12H4v-2z" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linejoin="round"/></svg></button>`;

export function emptyBlock(text, action = '') {
  return `<div class="empty-block"><p>${text}</p>${action}</div>`;
}
