import { esc } from '../format.js';
import { head } from './common.js';
import { authProviders } from '../config.js';

const CURRENCIES = ['USD', 'CAD', 'EUR', 'GBP', 'AUD', 'NZD', 'JPY', 'CHF', 'INR', 'MXN'];

export function signInBlock(cloud) {
  if (!cloud.configured) {
    return `<p>Sync is off. Your ledger lives in this browser only.</p>
      <p class="block-lede">To sync across devices or with a partner, paste your Firebase settings into <code>src/config.js</code>. The README walks through it in about ten minutes.</p>`;
  }
  return `
    ${authProviders.google ? `<button type="button" class="btn" data-act="signin-google">Continue with Google</button>` : ''}
    ${authProviders.email ? `<form class="email-auth" data-form="email-auth" novalidate>
      <div class="field"><label for="ea-email">Email</label><input id="ea-email" name="email" type="email" autocomplete="email" required></div>
      <div class="field"><label for="ea-pw">Password</label><input id="ea-pw" name="password" type="password" autocomplete="current-password" minlength="6" required></div>
      <p class="form-error" role="alert" hidden></p>
      <div class="form-actions">
        <button type="submit" class="btn" name="mode" value="signin">Sign in</button>
        <button type="submit" class="btn-text" name="mode" value="create">Create account</button>
        <button type="submit" class="btn-text" name="mode" value="reset">Email me a reset link</button>
      </div>
    </form>` : ''}`;
}

export function settings({ state, cloud }) {
  const st = state.settings;
  let html = head('Settings');

  html += `<section class="block" aria-labelledby="hh-h">
    <h2 id="hh-h" class="block-title">Household</h2>
    <div class="field field-check"><input type="checkbox" id="set-household" data-setting="household" ${st.household ? 'checked' : ''}>
      <label for="set-household">Two-person household</label>
      <span class="hint">Adds a person tag to accounts, income, bills, and categories, plus a switch to view each person or joint money. Turn it off and everything stays; tags are just hidden.</span></div>
    ${st.household ? `<div class="field-row">
      <div class="field"><label for="set-nameA">Person A</label><input id="set-nameA" data-setting="nameA" value="${esc(st.names.A)}"></div>
      <div class="field"><label for="set-nameB">Person B</label><input id="set-nameB" data-setting="nameB" value="${esc(st.names.B)}"></div>
      <div class="field"><label for="set-split">Split joint costs</label><select id="set-split" data-setting="split">
        <option value="even" ${st.split === 'even' ? 'selected' : ''}>Evenly</option>
        <option value="income" ${st.split === 'income' ? 'selected' : ''}>By share of income</option></select></div>
    </div>` : ''}
    <div class="field"><label for="set-cur">Currency</label><select id="set-cur" data-setting="currency">${CURRENCIES.map((c) => `<option ${c === st.currency ? 'selected' : ''}>${c}</option>`).join('')}</select></div>
  </section>`;

  html += `<section class="block" aria-labelledby="sy-h"><h2 id="sy-h" class="block-title">Sync and sign-in</h2>`;
  if (cloud.user) {
    const verified = cloud.user.emailVerified;
    html += `<p>Signed in as <strong>${esc(cloud.user.email || cloud.user.displayName || 'you')}</strong>. Changes save to your Firebase project and to this browser.</p>
      ${!verified ? `<p class="block-lede">Your email isn’t verified yet. A partner invite needs a verified email on their side, not yours, but verifying keeps password resets working. <button type="button" class="btn-link" data-act="resend-verify">Send the verification email again</button></p>` : ''}
      ${cloud.hid ? `<div class="field"><label for="hh-code">Household code</label><div class="inline"><input id="hh-code" readonly value="${esc(cloud.hid)}"><button type="button" class="btn-text" data-act="copy-code">Copy</button></div>
        <span class="hint">A partner pastes this under “Join a household” after you invite their email.</span></div>` : ''}
      <form class="inline-form" data-form="invite" novalidate>
        <div class="field"><label for="inv-email">Invite a partner by email</label><div class="inline"><input id="inv-email" name="email" type="email" autocomplete="off"><button type="submit" class="btn-text">Invite</button></div>
        <span class="hint">They sign in with that email (Google, or a verified email/password account), then join with the household code.</span></div>
      </form>
      <form class="inline-form" data-form="join" novalidate>
        <div class="field"><label for="join-code">Join a household</label><div class="inline"><input id="join-code" name="code" autocomplete="off"><button type="submit" class="btn-text">Join</button></div>
        <span class="hint">Joining switches this sign-in to the shared ledger. Back up first if you’ve entered numbers of your own.</span></div>
      </form>
      ${localStorage.getItem('keel:pre-sync-backup') ? `<p class="block-lede">This browser kept a copy of what was here before you signed in. <button type="button" class="btn-link" data-act="download-presync">Download it</button></p>` : ''}
      <button type="button" class="btn-text" data-act="signout">Sign out</button>`;
  } else {
    html += signInBlock(cloud);
  }
  html += `</section>`;

  html += `<section class="block" aria-labelledby="dt-h">
    <h2 id="dt-h" class="block-title">Your data</h2>
    <p class="block-lede">Backups are plain files you keep. Restoring one replaces what’s here.</p>
    <div class="btn-row">
      <button type="button" class="btn-text" data-act="export-json">Back up everything (JSON)</button>
      <button type="button" class="btn-text" data-act="export-csv">Snapshots as CSV</button>
      <button type="button" class="btn-text" data-act="export-accounts-csv">Account balances by month (CSV)</button>
      <button type="button" class="btn-text" data-act="import-json">Restore a backup</button>
    </div>
    <div class="btn-row">
      ${state.meta.sample ? `<button type="button" class="btn-text" data-act="clear-sample">Clear sample numbers</button>` : `<button type="button" class="btn-text" data-act="load-sample">Load sample numbers</button>`}
      <button type="button" class="btn-text is-danger" data-act="erase">Erase everything</button>
    </div>
  </section>`;
  return html;
}
