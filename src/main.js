// App shell: boot, render, event wiring, persistence, and sync.
import { store, emptyState, starterState, sampleState, normalize, loadLocal, saveLocal, STORAGE_KEY } from './state.js';
import { setCurrency, num, plain, download, toCSV, uid } from './format.js';
import { snapshotSheet, snapshotFlows } from './calc.js';
import { toast, confirmDialog } from './ui.js';
import * as forms from './forms.js';
import * as cloudApi from './cloud.js';
import { openCheckin } from './checkin.js';
import { openCsvTool } from './csv.js';
import { rail, navLinks } from './views/rail.js';
import { overview } from './views/overview.js';
import { accounts } from './views/accounts.js';
import { budget } from './views/budget.js';
import { goals } from './views/goals.js';
import { history } from './views/history.js';
import { settings } from './views/settings.js';
import { welcome } from './views/welcome.js';

const VIEWS = { overview, accounts, budget, goals, history, settings };
const ui = {
  view: viewFromHash(),
  scope: localStorage.getItem('keel:scope') || 'all',
  welcome: false,
};
const cloud = { configured: cloudApi.cloudConfigured(), user: null, hid: null, status: 'local', unlisten: null, myRevs: new Set(), dirty: false };

const $app = document.getElementById('app');
const $rail = document.getElementById('rail');
const $main = document.getElementById('main');
const $tabs = document.getElementById('tabs');

function viewFromHash() {
  const v = location.hash.replace('#', '');
  return ['overview', 'accounts', 'budget', 'goals', 'history', 'settings'].includes(v) ? v : 'overview';
}

/* ---------- Render ---------- */
let renderQueued = false;
function render() {
  if (renderQueued) return;
  renderQueued = true;
  requestAnimationFrame(() => { renderQueued = false; renderNow(); });
}

function renderNow() {
  const state = store.get();
  setCurrency(state.settings.currency);
  if (!state.settings.household) ui.scope = 'all';
  const active = document.activeElement;
  const fkey = active?.dataset?.fkey || (active?.id ? `#${active.id}` : null);
  const sel = active && 'selectionStart' in active ? [active.selectionStart, active.selectionEnd] : null;

  const ctx = { state, scope: ui.scope, ui, cloud };
  $app.classList.toggle('is-welcome', ui.welcome);
  if (ui.welcome) {
    $rail.innerHTML = '';
    $tabs.innerHTML = '';
    $main.innerHTML = welcome(ctx);
  } else {
    $rail.innerHTML = rail(ctx);
    $main.innerHTML = (VIEWS[ui.view] || overview)(ctx);
    $tabs.innerHTML = navLinks(ui.view);
  }
  document.title = `Keel: ${ui.welcome ? 'household money' : ({ overview: 'Overview', accounts: 'Accounts', budget: 'Budget', goals: 'Goals', history: 'History', settings: 'Settings' })[ui.view]}`;

  if (fkey) {
    const el = fkey.startsWith('#') ? document.getElementById(fkey.slice(1)) : document.querySelector(`[data-fkey="${CSS.escape(fkey)}"]`);
    if (el && el !== document.body) {
      el.focus({ preventScroll: true });
      if (sel && 'setSelectionRange' in el && el.type === 'text') { try { el.setSelectionRange(sel[0], sel[1]); } catch { /* ignore */ } }
    }
  }
}

/* ---------- Persistence ---------- */
let cloudTimer = null;
store.subscribe((state, info) => {
  if (!ui.welcome || info.keepWelcome !== true) saveLocal(state);
  if (cloud.user && cloud.hid && !info.fromCloud) {
    cloud.dirty = true;
    cloud.status = 'saving';
    clearTimeout(cloudTimer);
    cloudTimer = setTimeout(pushCloud, 700);
  }
  render();
});

async function pushCloud() {
  const rev = uid();
  cloud.myRevs.add(rev);
  try {
    await cloudApi.saveState(cloud.hid, cloud.user.uid, store.get(), rev);
    cloud.dirty = false;
    cloud.status = 'ok';
  } catch (err) {
    console.error(err);
    cloud.status = 'error';
    toast(err.code === 'permission-denied' ? 'Firebase refused the save. Check that firestore.rules are published.' : 'Couldn’t reach Firebase. Your changes are kept here and will sync on the next edit.');
  }
  render();
}

/* ---------- Cloud session ---------- */
async function onUser(user) {
  cloud.user = user;
  if (cloud.unlisten) { cloud.unlisten(); cloud.unlisten = null; }
  if (!user) { cloud.hid = null; cloud.status = 'local'; render(); return; }
  try {
    let hid = await cloudApi.getHouseholdId(user.uid);
    const local = store.get();
    if (!hid) {
      const seed = local.meta.sample || !local.accounts.length ? starterState(local.settings) : local;
      if (local.meta.sample) seed.settings.household = false;
      hid = await cloudApi.createHousehold(user, seed);
      toast(seed === local ? 'Signed in. This browser’s ledger now syncs to your account.' : 'Signed in. Your synced ledger is ready.');
    }
    await attachHousehold(hid);
  } catch (err) {
    console.error(err);
    cloud.status = 'error';
    toast(cloudApi.authMessage(err));
    render();
  }
}

async function attachHousehold(hid) {
  const data = await cloudApi.loadHousehold(hid);
  if (!data) throw Object.assign(new Error('Household not found'), { code: 'not-found' });
  const local = store.get();
  if (!local.meta.sample && local.accounts.length && JSON.stringify(local) !== JSON.stringify(normalize(data.state))) {
    localStorage.setItem('keel:pre-sync-backup', JSON.stringify(local));
  }
  cloud.hid = hid;
  cloud.status = 'ok';
  ui.welcome = false;
  store.replace(data.state, { fromCloud: true });
  cloud.unlisten = await cloudApi.listenHousehold(hid, (d) => {
    if (cloud.dirty || cloud.myRevs.has(d.rev)) return;
    store.replace(d.state, { fromCloud: true });
  });
}

/* ---------- Actions ---------- */
const actions = {
  scope: (el) => { ui.scope = el.dataset.scope; localStorage.setItem('keel:scope', ui.scope); render(); },
  checkin: () => openCheckin(),
  csv: () => openCsvTool(),
  'add-account': () => forms.accountForm(null, ui.scope),
  'edit-account': (el) => forms.accountForm(el.dataset.id),
  'add-envelope': (el) => forms.envelopeForm(null, el.dataset.parent),
  'edit-envelope': (el) => forms.envelopeForm(el.dataset.id),
  'add-income': () => forms.incomeForm(null, ui.scope),
  'edit-income': (el) => forms.incomeForm(el.dataset.id),
  'add-fixed': () => forms.fixedForm(null, ui.scope),
  'edit-fixed': (el) => forms.fixedForm(el.dataset.id),
  'add-variable': () => forms.variableForm(null, ui.scope),
  'edit-variable': (el) => forms.variableForm(el.dataset.id),
  'add-milestone': () => forms.milestoneForm(null),
  'edit-milestone': (el) => forms.milestoneForm(el.dataset.id),
  'delete-snapshot': (el) => forms.deleteSnapshot(el.dataset.id, el.closest('.snap')?.querySelector('.s-month')?.textContent || el.dataset.id),

  'start-sample': () => { ui.welcome = false; store.replace(sampleState()); go('overview'); },
  'start-blank': () => { ui.welcome = false; store.replace(starterState()); go('accounts'); setTimeout(() => forms.accountForm(null, 'all'), 50); },
  'load-sample': () => confirmDialog({
    title: 'Replace your numbers with sample data?', body: 'Everything here is swapped for a sample household. Back up first if you want to come back to your own numbers.',
    confirmLabel: 'Load sample', danger: true, onConfirm: () => { store.replace(sampleState()); toast('Sample numbers loaded.'); },
  }),
  'clear-sample': () => {
    const keep = store.get().settings;
    store.replace(starterState({ currency: keep.currency }));
    go('accounts');
    toast('Sample cleared. Add your first account to begin.');
  },
  erase: () => confirmDialog({
    title: 'Erase everything?', body: `This clears every account, plan, and snapshot${cloud.user ? ' here and in your synced household' : ' in this browser'}. Download a backup first if there’s any chance you’ll want it.`,
    confirmLabel: 'Erase everything', danger: true,
    onConfirm: () => { store.replace(emptyState()); if (!cloud.user) { localStorage.removeItem(STORAGE_KEY); ui.welcome = true; } render(); toast('Everything was erased.'); },
  }),

  'export-json': () => {
    const d = new Date().toISOString().slice(0, 10);
    download(`keel-backup-${d}.json`, JSON.stringify({ app: 'keel', exportedAt: new Date().toISOString(), state: store.get() }, null, 2), 'application/json');
    toast('Backup downloaded.');
  },
  'export-csv': () => {
    const s = store.get();
    const rows = [['Month', 'Assets', 'Liabilities', 'Net worth', 'Income expected', 'Income received', 'Spending planned', 'Spending actual', 'Savings planned', 'Savings moved', 'Note']];
    for (const snap of s.snapshots) {
      const sh = snapshotSheet(snap, 'all'); const f = snapshotFlows(snap, 'all');
      rows.push([snap.month, sh.assets, sh.liabilities, sh.net, f.incomePlanned, f.incomeActual, f.spendPlanned, f.spendActual, f.savePlanned, f.saveDone, snap.note || '']);
    }
    download('keel-snapshots.csv', toCSV(rows), 'text/csv');
  },
  'export-accounts-csv': () => {
    const s = store.get();
    const rows = [['Month', 'Account', 'Type', 'Owner', 'Balance']];
    for (const snap of s.snapshots) for (const a of snap.accounts) rows.push([snap.month, a.name, a.type, a.owner, a.balance]);
    download('keel-account-balances.csv', toCSV(rows), 'text/csv');
  },
  'import-json': () => {
    const input = document.createElement('input');
    input.type = 'file'; input.accept = '.json,application/json';
    input.onchange = () => {
      const file = input.files[0]; if (!file) return;
      const r = new FileReader();
      r.onload = () => {
        let data;
        try { data = JSON.parse(String(r.result)); } catch { toast('That file isn’t valid JSON. Choose a backup Keel exported.'); return; }
        const st = data.state || data;
        if (!st || !Array.isArray(st.accounts)) { toast('That file doesn’t look like a Keel backup. It needs an accounts list.'); return; }
        confirmDialog({
          title: 'Restore this backup?', body: `It has ${st.accounts.length} accounts and ${(st.snapshots || []).length} snapshots, and replaces everything here.`,
          confirmLabel: 'Restore backup', onConfirm: () => { ui.welcome = false; store.replace(st); toast('Backup restored.'); },
        });
      };
      r.readAsText(file);
    };
    input.click();
  },
  'download-presync': () => {
    const raw = localStorage.getItem('keel:pre-sync-backup');
    if (raw) download('keel-before-sign-in.json', JSON.stringify({ app: 'keel', state: JSON.parse(raw) }, null, 2), 'application/json');
  },

  'signin-google': async () => { try { await cloudApi.signInGoogle(); } catch (e) { toast(cloudApi.authMessage(e)); } },
  signout: async () => { await cloudApi.signOut(); toast('Signed out. This browser keeps a copy of the ledger.'); },
  'resend-verify': async () => { try { await cloudApi.resendVerification(); toast('Verification email sent.'); } catch (e) { toast(cloudApi.authMessage(e)); } },
  'copy-code': async () => { try { await navigator.clipboard.writeText(cloud.hid); toast('Household code copied.'); } catch { document.getElementById('hh-code')?.select(); } },
};

function go(view) {
  ui.view = view;
  if (location.hash !== `#${view}`) location.hash = view;
  render();
}

document.addEventListener('click', (e) => {
  const el = e.target.closest('[data-act]');
  if (!el) return;
  const fn = actions[el.dataset.act];
  if (fn) { e.preventDefault(); fn(el); }
});

// Inline edits in tables: data-edit="collection|id|field"
document.addEventListener('change', (e) => {
  const t = e.target;
  if (t.closest('#ci') || t.closest('#dlg')) return;
  if (t.dataset.edit) {
    const [col, id, field] = t.dataset.edit.split('|');
    const blankNull = col === 'income' && field === 'actual' && t.value.trim() === '';
    store.update((s) => {
      const item = s[col].find((x) => x.id === id);
      if (item) item[field] = blankNull ? null : num(t.value);
    });
  } else if (t.dataset.toggle) {
    store.update((s) => { s.month[t.dataset.toggle][t.dataset.id] = t.checked; });
  } else if (t.dataset.setting) {
    const k = t.dataset.setting;
    store.update((s) => {
      if (k === 'household') s.settings.household = t.checked;
      else if (k === 'nameA') s.settings.names.A = t.value.trim() || 'Me';
      else if (k === 'nameB') s.settings.names.B = t.value.trim() || 'Partner';
      else s.settings[k] = t.value;
    });
  }
});

// Enter in a table cell commits and moves down, like a spreadsheet.
document.addEventListener('keydown', (e) => {
  if (e.key !== 'Enter' || !e.target.matches?.('#main input.cell-input')) return;
  e.preventDefault();
  const all = [...document.querySelectorAll('#main input.cell-input')];
  const i = all.indexOf(e.target);
  const nextKey = all[i + 1]?.dataset.fkey;
  e.target.blur();
  if (nextKey) requestAnimationFrame(() => requestAnimationFrame(() => {
    const n = document.querySelector(`[data-fkey="${CSS.escape(nextKey)}"]`);
    n?.focus(); n?.select();
  }));
});
// Show formatted value while not focused, raw while editing.
document.addEventListener('focusin', (e) => { if (e.target.matches?.('input.cell-input')) e.target.select(); });

document.addEventListener('submit', async (e) => {
  const form = e.target.closest('[data-form]');
  if (!form) return;
  e.preventDefault();
  const kind = form.dataset.form;
  const err = form.querySelector('.form-error');
  const fail = (m) => { if (err) { err.textContent = m; err.hidden = false; } else toast(m); };
  if (kind === 'email-auth') {
    const mode = e.submitter?.value || 'signin';
    const email = form.email.value.trim(); const pw = form.password.value;
    if (!email) return fail('Add your email to continue.');
    try {
      if (mode === 'reset') { await cloudApi.resetPassword(email); toast('If that email has an account, a reset link is on its way.'); return; }
      if (pw.length < 6) return fail('Use a password of at least 6 characters.');
      if (mode === 'create') { await cloudApi.createEmailAccount(email, pw); toast('Account created. Check your inbox to verify the email.'); }
      else await cloudApi.signInEmail(email, pw);
    } catch (ex) { fail(cloudApi.authMessage(ex)); }
  } else if (kind === 'invite') {
    const email = form.email.value.trim();
    if (!/^\S+@\S+\.\S+$/.test(email)) return toast('That email address looks incomplete.');
    try { await cloudApi.invitePartner(cloud.hid, email); form.reset(); toast(`Invited ${email}. Send them the household code.`); }
    catch (ex) { toast(cloudApi.authMessage(ex)); }
  } else if (kind === 'join') {
    const code = form.code.value.trim();
    if (!code) return toast('Paste the household code your partner copied from Settings.');
    try { await cloudApi.joinHousehold(code, cloud.user); await attachHousehold(code); toast('Joined. You’re both looking at the same ledger now.'); }
    catch (ex) { console.error(ex); toast(ex.code === 'permission-denied' ? 'That household hasn’t invited this email yet, or the email isn’t verified. Ask your partner to invite the exact address you signed in with.' : cloudApi.authMessage(ex)); }
  }
});

window.addEventListener('hashchange', () => {
  ui.view = viewFromHash();
  render();
  requestAnimationFrame(() => { document.querySelector('.view-title')?.focus({ preventScroll: true }); window.scrollTo(0, 0); });
});
window.matchMedia('(min-width: 900px)').addEventListener('change', render);

/* ---------- Boot ---------- */
(function boot() {
  const saved = loadLocal();
  if (saved) store.replace(saved);
  else { ui.welcome = true; store.replace(emptyState(), { keepWelcome: true }); }
  renderNow();
  if (cloud.configured) {
    cloudApi.watchAuth(onUser).catch((err) => {
      console.error(err);
      toast('Couldn’t load Firebase, so Keel is running in this browser only. Check src/config.js and your connection.');
    });
  }
})();

export { plain };
