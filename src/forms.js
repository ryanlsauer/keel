// Add / edit dialogs for every list in the ledger.
import { store, TYPE_INFO, TYPE_ORDER, kindOf } from './state.js';
import { uid, esc, money } from './format.js';
import { openForm, confirmDialog, toast } from './ui.js';

const ownerOptions = (s) => [['A', s.settings.names.A || 'Me'], ['B', s.settings.names.B || 'Partner'], ['J', 'Joint / shared']];
const ownerField = (s) => (s.settings.household
  ? [{ name: 'owner', label: 'Belongs to', type: 'select', options: ownerOptions(s) }]
  : []);
const defaultOwner = (s, scope) => (s.settings.household ? (scope && scope !== 'all' ? scope : 'J') : 'A');

function removeFrom(list, id, what) {
  store.update((s) => { s[list] = s[list].filter((x) => x.id !== id); });
  toast(`${what} removed.`);
}

export function accountForm(id, scope) {
  const s = store.get();
  const a = s.accounts.find((x) => x.id === id);
  const assetTypes = TYPE_ORDER.filter((t) => TYPE_INFO[t].kind === 'asset');
  openForm({
    title: a ? `Edit ${a.name}` : 'Add an account',
    intro: a ? '' : 'Balances only. Keel never asks for logins or account numbers.',
    values: a || { type: 'checking', owner: defaultOwner(s, scope), spendable: true },
    fields: [
      { name: 'name', label: 'Name', required: true, hint: 'What you call it, like “Joint checking” or “401(k)”.' },
      { name: 'type', label: 'Type', type: 'select', options: TYPE_ORDER.map((t) => [t, TYPE_INFO[t].label]) },
      ...ownerField(s),
      { name: 'balance', label: 'Current balance', type: 'money', hint: 'For cards and loans, enter what you owe as a positive number.' },
      { name: 'spendable', label: 'Counts as spendable cash', type: 'checkbox', hint: 'Included in safe-to-spend. Usually just checking.', when: { field: 'type', in: assetTypes } },
      { name: 'payInFull', label: 'Paid in full each month', type: 'checkbox', hint: 'Reserves this balance out of safe-to-spend.', when: { field: 'type', in: ['credit'] } },
      { name: 'monthly', label: 'Planned monthly contribution', type: 'money', hint: 'Optional. Shows up as a transfer to make each month.', when: { field: 'type', in: assetTypes } },
      { name: 'target', label: 'Savings target', type: 'money', hint: 'Optional. Turns this account into a goal with a projected date.', when: { field: 'type', in: assetTypes } },
      { name: 'note', label: 'Note', hint: 'Optional, e.g. “Matures in August”.' },
    ],
    submitLabel: a ? 'Save account' : 'Add account',
    onSubmit: (v) => {
      store.update((st) => {
        const asset = TYPE_INFO[v.type].kind === 'asset';
        const clean = { ...v, spendable: asset && v.spendable, payInFull: v.type === 'credit' && v.payInFull, monthly: asset ? v.monthly : 0, target: asset ? v.target : 0 };
        if (a) Object.assign(st.accounts.find((x) => x.id === id), clean);
        else st.accounts.push({ id: uid(), owner: 'A', ...clean });
      });
      toast(a ? 'Account saved.' : 'Account added.');
    },
    onDelete: a ? () => {
      const kids = s.envelopes.filter((e) => e.parentId === id);
      store.update((st) => {
        st.accounts = st.accounts.filter((x) => x.id !== id);
        st.envelopes = st.envelopes.filter((e) => e.parentId !== id);
      });
      toast(kids.length ? `Account and ${kids.length} envelope${kids.length > 1 ? 's' : ''} removed. Snapshots keep their history.` : 'Account removed. Snapshots keep its history.');
    } : null,
    deleteLabel: 'Remove account',
  });
}

export function envelopeForm(id, parentId) {
  const s = store.get();
  const e = s.envelopes.find((x) => x.id === id);
  const parents = s.accounts.filter((a) => kindOf(a) === 'asset');
  if (!parents.length) { toast('Add a savings account first. Envelopes live inside one.'); return; }
  const preferred = parentId || parents.find((a) => a.type === 'savings')?.id || parents[0].id;
  openForm({
    title: e ? `Edit ${e.name}` : 'Add a savings envelope',
    intro: e ? '' : 'An envelope is money set aside inside a real account. It doesn’t move anything at your bank; it just labels part of the balance.',
    values: e || { parentId: preferred },
    fields: [
      { name: 'name', label: 'Name', required: true, hint: 'Like “Travel” or “Move-in fund”.' },
      { name: 'parentId', label: 'Lives inside', type: 'select', options: parents.map((a) => [a.id, `${a.name} (${money(a.balance)})`]) },
      { name: 'balance', label: 'Set aside so far', type: 'money' },
      { name: 'monthly', label: 'Planned monthly amount', type: 'money', hint: 'Optional.' },
      { name: 'target', label: 'Target', type: 'money', hint: 'Optional. Adds a progress bar and an estimated date.' },
    ],
    submitLabel: e ? 'Save envelope' : 'Add envelope',
    onSubmit: (v) => {
      store.update((st) => {
        if (e) Object.assign(st.envelopes.find((x) => x.id === id), v);
        else st.envelopes.push({ id: uid(), ...v });
      });
      toast(e ? 'Envelope saved.' : 'Envelope added.');
    },
    onDelete: e ? () => removeFrom('envelopes', id, 'Envelope') : null,
    deleteLabel: 'Remove envelope',
  });
}

export function incomeForm(id, scope) {
  const s = store.get();
  const i = s.income.find((x) => x.id === id);
  openForm({
    title: i ? `Edit ${i.name}` : 'Add income',
    values: i || { owner: s.settings.household && scope !== 'all' ? scope : 'A' },
    fields: [
      { name: 'name', label: 'Source', required: true, hint: 'A job, a side gig, benefits. Monthly take-home.' },
      ...(s.settings.household ? [{ name: 'owner', label: 'Earned by', type: 'select', options: ownerOptions(s) }] : []),
      { name: 'planned', label: 'Expected each month', type: 'money' },
      { name: 'actual', label: 'Received this month', type: 'money', nullable: true, hint: 'Leave blank until it lands.' },
    ],
    submitLabel: i ? 'Save income' : 'Add income',
    onSubmit: (v) => {
      store.update((st) => {
        if (i) Object.assign(st.income.find((x) => x.id === id), v);
        else st.income.push({ id: uid(), owner: 'A', ...v });
      });
    },
    onDelete: i ? () => removeFrom('income', id, 'Income source') : null,
    deleteLabel: 'Remove',
  });
}

export function fixedForm(id, scope) {
  const s = store.get();
  const f = s.fixed.find((x) => x.id === id);
  openForm({
    title: f ? `Edit ${f.name}` : 'Add a fixed bill',
    intro: f ? '' : 'Fixed bills repeat every month automatically until you change them.',
    values: f || { owner: defaultOwner(s, scope), dueDay: 1 },
    fields: [
      { name: 'name', label: 'Bill', required: true },
      ...ownerField(s),
      { name: 'amount', label: 'Amount', type: 'money' },
      { name: 'dueDay', label: 'Due day of month', type: 'number', min: 1, max: 31, hint: 'Optional. Sorts the “still to pay” list.' },
    ],
    submitLabel: f ? 'Save bill' : 'Add bill',
    onSubmit: (v) => {
      store.update((st) => {
        if (f) Object.assign(st.fixed.find((x) => x.id === id), v);
        else st.fixed.push({ id: uid(), owner: 'A', ...v });
      });
    },
    onDelete: f ? () => removeFrom('fixed', id, 'Bill') : null,
    deleteLabel: 'Remove bill',
  });
}

export function variableForm(id, scope) {
  const s = store.get();
  const v0 = s.variable.find((x) => x.id === id);
  openForm({
    title: v0 ? `Edit ${v0.name}` : 'Add a spending category',
    intro: v0 ? '' : 'One monthly total per category. No receipts, no line items.',
    values: v0 || { owner: defaultOwner(s, scope) },
    fields: [
      { name: 'name', label: 'Category', required: true },
      ...ownerField(s),
      { name: 'limit', label: 'Monthly limit', type: 'money' },
      { name: 'actual', label: 'Spent so far this month', type: 'money' },
    ],
    submitLabel: v0 ? 'Save category' : 'Add category',
    onSubmit: (v) => {
      store.update((st) => {
        if (v0) Object.assign(st.variable.find((x) => x.id === id), v);
        else st.variable.push({ id: uid(), owner: 'A', ...v });
      });
    },
    onDelete: v0 ? () => removeFrom('variable', id, 'Category') : null,
    deleteLabel: 'Remove category',
  });
}

export function milestoneForm(id) {
  const s = store.get();
  const m = s.milestones.find((x) => x.id === id);
  openForm({
    title: m ? 'Edit milestone' : 'Add a net worth milestone',
    values: m || {},
    fields: [
      { name: 'label', label: 'Name', required: true, hint: 'Like “Debt-free” at 0, or “Six figures”.' },
      { name: 'amount', label: 'Net worth to reach', type: 'money' },
    ],
    submitLabel: m ? 'Save milestone' : 'Add milestone',
    onSubmit: (v) => {
      store.update((st) => {
        if (m) Object.assign(st.milestones.find((x) => x.id === id), v);
        else st.milestones.push({ id: uid(), ...v });
      });
    },
    onDelete: m ? () => removeFrom('milestones', id, 'Milestone') : null,
    deleteLabel: 'Remove milestone',
  });
}

export function deleteSnapshot(month, label) {
  confirmDialog({
    title: `Delete the ${label} snapshot?`,
    body: `Current balances and plans stay as they are. Only this saved point in history goes away. Export a backup first if you might want it later.`,
    confirmLabel: 'Delete snapshot', danger: true,
    onConfirm: () => { store.update((s) => { s.snapshots = s.snapshots.filter((x) => x.month !== month); }); toast('Snapshot deleted.'); },
  });
}
export { esc };
