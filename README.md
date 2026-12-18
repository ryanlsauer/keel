# Keel

A household money dashboard you update once or twice a month. It answers two questions:
**how much is safe to spend right now**, and **are we getting ahead**.

No bank linking. No receipts. No line items. You type balances and a few category totals at a
monthly check-in; fixed bills and savings plans roll over on their own.

Works solo out of the box. Turn on two-person household mode later to tag accounts, income,
bills and categories as yours, your partner’s, or joint.

---

## What’s inside

| Feature | Where |
|---|---|
| Safe-to-spend with its arithmetic shown (cash − bills still due − savings still to move − cards paid in full) | Left rail (top on mobile) |
| Net worth, assets, liabilities, change since last month | Rail, Accounts, History |
| Accounts with total-balance-only investments, owner tags | Accounts |
| Virtual envelopes inside a real savings account, with an “unassigned” remainder that keeps it reconciled | Accounts |
| Income, fixed bills (auto-rollover), spending categories with limits, planned vs actual | Budget |
| “Does the plan balance?” check | Budget |
| Goals with progress and projected dates (recent pace, or your planned monthly amount) | Goals |
| Net worth milestones with projected dates | Goals |
| Six-step monthly check-in that saves a dated snapshot and can roll into a fresh month | “Start monthly check-in” |
| Local-only CSV quick-sum: drop a bank export, map merchants or bank categories to your categories, apply only the totals | Budget → “Tally a bank CSV” |
| Household split: view All / Person A / Person B / Joint; “who carries what” with even or income-based split | Rail switch, Overview, Settings |
| Snapshot history with per-month detail | History |
| JSON backup and restore, snapshot CSV, account-balance-by-month CSV | History, Settings |
| Sample household with five months of history, blank start, or sign in | First screen |

---

## 1. Try it on your computer (two minutes)

ES modules don’t load from `file://`, so serve the folder with any static server:

```bash
cd keel
python3 -m http.server 8000
# open http://localhost:8000
```

Pick **Explore with sample numbers**. Everything works in local-only mode: data saves to this
browser’s localStorage. Sign-in and sync are the only things that need Firebase.

---

## 2. Put it on GitHub Pages

1. Create a new GitHub repository (public, or private on a plan that supports Pages).
2. From the `keel` folder:

   ```bash
   git init
   git add .
   git commit -m "Keel"
   git branch -M main
   git remote add origin https://github.com/YOUR-USERNAME/YOUR-REPO.git
   git push -u origin main
   ```

3. In the repo on GitHub: **Settings → Pages → Build and deployment → Source: GitHub Actions**.
   The included workflow (`.github/workflows/pages.yml`) publishes on every push to `main`.
4. Watch the **Actions** tab. When it’s green, your site is at
   `https://YOUR-USERNAME.github.io/YOUR-REPO/`.

**No-Actions alternative:** Settings → Pages → Source: **Deploy from a branch** → `main` / `(root)`.
The `.nojekyll` file is already there so GitHub serves the files as-is.

There is no build step. What’s in the repo is what’s served.

---

## 3. Connect your own Firebase (about ten minutes)

### 3a. Create the project
1. Go to <https://console.firebase.google.com> → **Add project**. Analytics is optional; Keel doesn’t use it.

### 3b. Turn on sign-in
2. **Build → Authentication → Get started → Sign-in method**.
3. Enable **Google** (choose a support email) and **Email/Password**.
4. **Authentication → Settings → Authorized domains → Add domain**: `YOUR-USERNAME.github.io`
   (`localhost` is already listed for local testing).

### 3c. Create the database and lock it down
5. **Build → Firestore Database → Create database** → *Start in production mode* → pick a region near you.
6. Open the **Rules** tab, replace everything with the contents of `firestore.rules` from this repo, click **Publish**.

### 3d. Paste your config
7. Click the gear → **Project settings → General → Your apps → Web (`</>`)**. Register an app
   named “Keel”. Skip Firebase Hosting.
8. Copy the `firebaseConfig` object it shows into **`src/config.js`**, replacing the placeholder:

   ```js
   export const firebaseConfig = {
     apiKey: 'AIza…',
     authDomain: 'your-project.firebaseapp.com',
     projectId: 'your-project',
     storageBucket: 'your-project.appspot.com',
     messagingSenderId: '1234567890',
     appId: '1:1234567890:web:abc123',
   };
   ```

9. Commit and push. After the Pages deploy finishes, the sign-in options appear on the first
   screen and in **Settings → Sync and sign-in**.

**Is it OK to commit that config?** Yes. A Firebase web config identifies your project; it isn’t a
password. What protects your data is `firestore.rules`. For extra hardening, restrict the API key to
your domain in Google Cloud Console → APIs & Services → Credentials → your Browser key →
*Website restrictions* → add `https://YOUR-USERNAME.github.io/*` and `http://localhost:8000/*`.

### What happens when you sign in
- First sign-in creates a **household** document that contains only you. If you’d already entered
  real numbers in this browser, they become the household’s starting data. Sample data is not uploaded.
- If your account already has a household, the synced copy wins, and the browser keeps the
  earlier local copy so you can download it from Settings.
- Every edit saves to the browser immediately and to Firestore about a second later. The rail shows
  “Synced”, “Saving…”, or “Sync paused” if Firebase can’t be reached.

---

## 4. Adding a partner later

1. **Settings → Two-person household**: turn it on and set both names. Existing items stay tagged
   to you; retag accounts or bills as Joint or Partner from their edit buttons.
2. **Settings → Invite a partner by email**: enter the email they’ll sign in with.
3. Copy the **household code** from Settings and send it to them.
4. They open the site, sign in (Google, or email/password with the verification link clicked), go to
   **Settings → Join a household**, paste the code.

Both of you now edit the same ledger, and changes appear on the other device live.

The rules only let someone join if (a) their **verified** email is on the invite list and (b) the only
thing they change is adding themselves to `members`.

---

## How the numbers work

**Safe to spend** = spendable cash (accounts marked “Counts as spendable cash”)
− fixed bills not yet ticked as paid this month
− planned savings transfers not yet ticked as done
− balances of cards marked “Paid in full each month”.
Remaining category budgets are shown as “inside this” rather than subtracted, so the number stays a
ceiling, not a forecast.

**Envelopes** live inside a real account. The account’s balance minus all its envelopes is shown as
**Unassigned**. If envelopes add up to more than the account, you’ll see how much to adjust.

**Goal dates** use the average monthly change over the last three snapshots. With no history (or no
growth), they fall back to the monthly amount you planned. **Milestone dates** use net worth’s
average monthly change over up to six months.

**Month rollover** happens only when you choose it at the end of a check-in: paid ticks, received
income and category totals clear; bills, limits and plans carry forward. If a calendar month passes
without a check-in, the Overview offers to close out the old one.

**Scope** (All / A / B / Joint) filters every calculation by owner tag. Envelopes inherit the owner of
the account they sit in.

---

## Architecture and trade-offs

- **Vanilla ES modules, no build.** GitHub Pages serves the repo directly; there’s no Node toolchain
  to keep updated. The trade-off is no TypeScript or JSX. The code is split by job (`calc.js` is pure
  math, `views/*` are render functions returning HTML strings, `main.js` wires events) so it stays
  readable without a framework.
- **Firebase loads lazily from Google’s CDN**, pinned to 10.12.2, and only when `config.js` has a real
  key. Local-only mode makes no network calls besides Google Fonts.
- **One Firestore document per household**, holding the whole ledger including snapshots. Reads are a
  single document, sync is one listener, and rules are simple. Firestore’s 1 MB document limit fits
  roughly 25+ years of monthly snapshots for a typical household. If you ever approach it, move
  `snapshots` into a subcollection (`cloud.js` is the only file that would change).
- **Last write wins.** If both partners edit at the same moment, the later save replaces the earlier
  one. With a once-a-month ritual that’s rarely an issue; the app ignores incoming updates while you
  have unsaved edits so your typing isn’t overwritten mid-field.
- **The CSV tool never stores transactions.** The file is read with `FileReader`, grouped in memory,
  and discarded when the dialog closes. Only category totals you apply are saved.
- **Everything is portable.** JSON backup restores the full ledger anywhere; CSV exports open in any
  spreadsheet.

## Files

```
index.html               app shell
assets/styles.css        all styling (tokens at the top, dark mode, mobile, reduced motion)
src/config.js            ← paste your Firebase config here
src/main.js              boot, render loop, events, persistence, sync
src/state.js             data model, defaults, sample household, snapshots, rollover
src/calc.js              pure calculations (safe-to-spend, plan vs actual, goals, splits)
src/cloud.js             Firebase Auth + Firestore adapter
src/checkin.js           the monthly check-in flow
src/csv.js               local-only CSV quick-sum
src/forms.js             add/edit dialogs
src/ui.js                dialog builder, toasts, meters
src/charts.js            SVG net worth chart
src/views/*.js           one file per screen
firestore.rules          security rules to paste into Firebase
.github/workflows/pages.yml  GitHub Pages deploy
DESIGN.md                the design plan and how it was checked against defaults
```

## Troubleshooting

| You see | Do this |
|---|---|
| Blank page locally | Serve over http (`python3 -m http.server`), not by double-clicking `index.html`. |
| “This site’s domain isn’t on the Firebase authorized list” | Add `YOUR-USERNAME.github.io` under Authentication → Settings → Authorized domains. |
| “Firebase refused access” / “Sync paused” | Publish `firestore.rules` (Firestore → Rules). Check the project ID in `config.js`. |
| Partner can’t join | Invite the exact email they signed in with; email/password accounts must click the verification link first. |
| Google window closes immediately | Allow pop-ups for the site. |
| Site 404s on Pages | Settings → Pages source must be “GitHub Actions” (or branch `main` / root), and the Actions run must be green. |
