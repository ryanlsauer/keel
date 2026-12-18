import { signInBlock } from './settings.js';

export function welcome({ cloud }) {
  return `<div class="welcome">
    <p class="brand brand-lg">Keel</p>
    <h1 class="welcome-title" tabindex="-1">How much is safe to spend, and are we getting ahead?</h1>
    <p class="welcome-lede">Keel answers both from a check-in once or twice a month. You type in balances and a few totals. No bank logins, no receipts, no line items.</p>
    <div class="welcome-choices">
      <div class="choice">
        <h2>Look around first</h2>
        <p>Loads a sample two-person household with five months of history. Clear it whenever you like.</p>
        <button type="button" class="btn" data-act="start-sample">Explore with sample numbers</button>
      </div>
      <div class="choice">
        <h2>Start my own</h2>
        <p>A blank ledger saved in this browser. You can turn on sync later without losing anything.</p>
        <button type="button" class="btn" data-act="start-blank">Start a blank ledger</button>
      </div>
      <div class="choice">
        <h2>Sign in and sync</h2>
        ${signInBlock(cloud)}
      </div>
    </div>
  </div>`;
}
