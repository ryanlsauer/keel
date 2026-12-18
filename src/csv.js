// Local-only CSV quick-sum. The file is read with FileReader in this tab, grouped
// into totals, and thrown away. Only the totals you choose to apply are saved.
import { store } from './state.js';
import { esc, money, num } from './format.js';
import { toast } from './ui.js';

export function parseCSV(text) {
  const rows = [];
  let row = [], field = '', q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) {
      if (c === '"') { if (text[i + 1] === '"') { field += '"'; i++; } else q = false; }
      else field += c;
    } else if (c === '"') q = true;
    else if (c === ',') { row.push(field); field = ''; }
    else if (c === '\n' || c === '\r') {
      if (c === '\r' && text[i + 1] === '\n') i++;
      row.push(field); field = '';
      if (row.some((x) => x.trim() !== '')) rows.push(row);
      row = [];
    } else field += c;
  }
  row.push(field);
  if (row.some((x) => x.trim() !== '')) rows.push(row);
  return rows;
}

const HINTS = [
  [['grocer', 'food at home', 'supermarket'], ['grocery', 'market', 'safeway', 'kroger', 'trader joe', 'whole foods', 'aldi', 'publix', 'wegmans', 'costco', 'food lion', 'harris teeter', 'heb', 'giant', 'lidl', 'sprouts']],
  [['dining', 'restaurant', 'eating out', 'food out', 'takeout'], ['restaurant', 'cafe', 'coffee', 'starbucks', 'doordash', 'uber eats', 'grubhub', 'pizza', 'grill', 'chipotle', 'mcdonald', 'taco', 'sushi', 'bakery', 'bar ']],
  [['transport', 'gas', 'fuel', 'car', 'getting around', 'commute'], ['shell', 'exxon', 'chevron', 'bp ', 'sunoco', 'fuel', 'gas', 'uber', 'lyft', 'parking', 'toll', 'transit', 'metro', 'wawa', 'speedway']],
  [['shopping', 'household', 'home'], ['amazon', 'target', 'walmart', 'home depot', 'lowe', 'ikea', 'etsy']],
  [['fun', 'entertainment', 'discretionary'], ['cinema', 'theater', 'steam', 'ticket', 'concert', 'bowling']],
];

function guessCategory(text, cats) {
  const t = ` ${text.toLowerCase()} `;
  const direct = cats.find((c) => t.includes(c.name.toLowerCase()));
  if (direct) return direct.id;
  for (const [catWords, merchants] of HINTS) {
    if (merchants.some((m) => t.includes(m)) || catWords.some((w) => t.includes(w))) {
      const hit = cats.find((c) => catWords.some((w) => c.name.toLowerCase().includes(w)));
      if (hit) return hit.id;
    }
  }
  return '';
}

const merchantKey = (desc) => desc.toUpperCase().replace(/[#*]\S*/g, ' ').replace(/\d+/g, ' ').replace(/[^A-Z&' ]/g, ' ').replace(/\s+/g, ' ').trim().split(' ').slice(0, 3).join(' ') || 'OTHER';

let parsed = null; // in-memory only

export function openCsvTool() {
  const dlg = document.getElementById('dlg');
  parsed = null;
  dlg.innerHTML = `<div class="form csv">
    <h2 class="form-title">Tally a bank CSV</h2>
    <p class="form-intro">Download a statement as CSV from your bank or card site and drop it here. It’s read inside this browser tab and never uploaded or stored. Only the category totals you apply are saved.</p>
    <label class="drop" tabindex="0"><input type="file" accept=".csv,text/csv" class="sr-only" data-csv-file>
      <span class="drop-main">Drop a CSV here, or choose a file</span><span class="drop-sub">Works with most bank and card exports</span></label>
    <div class="csv-work"></div>
    <div class="form-actions"><span class="grow"></span><button type="button" class="btn-text" data-csv-close>Close</button></div>
  </div>`;
  const drop = dlg.querySelector('.drop');
  const input = dlg.querySelector('[data-csv-file]');
  drop.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); input.click(); } });
  drop.addEventListener('dragover', (e) => { e.preventDefault(); drop.classList.add('is-over'); });
  drop.addEventListener('dragleave', () => drop.classList.remove('is-over'));
  drop.addEventListener('drop', (e) => { e.preventDefault(); drop.classList.remove('is-over'); if (e.dataTransfer.files[0]) read(e.dataTransfer.files[0]); });
  input.addEventListener('change', () => input.files[0] && read(input.files[0]));
  dlg.querySelector('[data-csv-close]').onclick = () => dlg.close();
  dlg.addEventListener('close', () => { parsed = null; }, { once: true });
  dlg.showModal();
  drop.focus();
}

function read(file) {
  const work = document.querySelector('#dlg .csv-work');
  if (file.size > 5 * 1024 * 1024) { work.innerHTML = `<p class="form-error">That file is over 5 MB. Export a single month instead.</p>`; return; }
  const r = new FileReader();
  r.onload = () => {
    const rows = parseCSV(String(r.result));
    const hi = rows.findIndex((row) => row.filter((c) => c.trim()).length >= 2 && row.some((c) => /amount|debit|credit|description|payee|merchant/i.test(c)));
    const headerIdx = hi >= 0 ? hi : 0;
    const header = rows[headerIdx]?.map((h, i) => h.trim() || `Column ${i + 1}`) || [];
    const body = rows.slice(headerIdx + 1).filter((r2) => r2.length >= Math.min(2, header.length));
    if (!header.length || !body.length) { work.innerHTML = `<p class="form-error">Couldn’t find rows in that file. Check it’s a CSV export, not a PDF statement saved with a .csv name.</p>`; return; }
    const find = (re) => header.findIndex((h) => re.test(h));
    parsed = {
      header, body, name: file.name,
      map: {
        desc: Math.max(0, find(/desc|payee|merchant|name|memo|details/i)),
        amount: find(/^amount$|amount|amt/i),
        debit: find(/debit|withdraw|charge|outflow/i),
        credit: find(/credit|deposit|inflow/i),
        cat: find(/category/i),
        sign: 'auto',
      },
      assign: {},
    };
    renderWork();
  };
  r.onerror = () => { work.innerHTML = `<p class="form-error">The browser couldn’t read that file. Try saving it again from your bank.</p>`; };
  r.readAsText(file);
}

function spendRows() {
  const { body, map } = parsed;
  const out = [];
  let skipped = 0;
  const amounts = [];
  for (const r of body) {
    let amt;
    if (map.debit >= 0 && map.amount < 0) {
      const d = num(r[map.debit]); const c = map.credit >= 0 ? num(r[map.credit]) : 0;
      amt = d ? Math.abs(d) : -Math.abs(c);
    } else {
      amt = num(r[map.amount]);
      amounts.push(amt);
    }
    out.push({ desc: (r[map.desc] || '').trim(), cat: map.cat >= 0 ? (r[map.cat] || '').trim() : '', amt });
  }
  // Sign: for a single amount column, spending is usually negative. "auto" picks whichever sign is more common.
  if (!(map.debit >= 0 && map.amount < 0)) {
    let negIsSpend = map.sign === 'neg';
    if (map.sign === 'auto') negIsSpend = amounts.filter((a) => a < 0).length >= amounts.filter((a) => a > 0).length;
    out.forEach((o) => { o.amt = negIsSpend ? -o.amt : o.amt; });
  }
  const spend = out.filter((o) => { if (o.amt > 0) return true; skipped++; return false; });
  return { spend, skipped };
}

function renderWork() {
  const work = document.querySelector('#dlg .csv-work');
  if (!parsed || !work) return;
  const s = store.get();
  const cats = s.variable;
  const { header, map } = parsed;
  const opt = (sel, allowNone) => `${allowNone ? `<option value="-1" ${sel < 0 ? 'selected' : ''}>None</option>` : ''}${header.map((h, i) => `<option value="${i}" ${i === sel ? 'selected' : ''}>${esc(h)}</option>`).join('')}`;
  const { spend, skipped } = spendRows();
  const groups = new Map();
  for (const r of spend) {
    const key = map.cat >= 0 && r.cat ? r.cat : merchantKey(r.desc);
    if (!groups.has(key)) groups.set(key, { key, total: 0, count: 0, sample: r.desc });
    const g = groups.get(key); g.total += r.amt; g.count++;
  }
  const list = [...groups.values()].sort((a, b) => b.total - a.total);
  for (const g of list) if (!(g.key in parsed.assign)) parsed.assign[g.key] = guessCategory(`${g.key} ${g.sample}`, cats);
  const totals = {};
  for (const g of list) { const id = parsed.assign[g.key]; if (id) totals[id] = (totals[id] || 0) + g.total; }

  work.innerHTML = `
    <p class="csv-file">${esc(parsed.name)}: ${parsed.body.length} rows, ${spend.length} counted as spending${skipped ? `, ${skipped} payments or refunds left out` : ''}.</p>
    <fieldset class="csv-map"><legend>Which columns hold what</legend>
      <div class="field-row">
        <div class="field"><label for="m-desc">Description</label><select id="m-desc" data-map="desc">${opt(map.desc)}</select></div>
        <div class="field"><label for="m-amt">Amount</label><select id="m-amt" data-map="amount">${opt(map.amount, true)}</select></div>
        <div class="field"><label for="m-deb">Or debit column</label><select id="m-deb" data-map="debit">${opt(map.debit, true)}</select></div>
        <div class="field"><label for="m-cat">Bank category</label><select id="m-cat" data-map="cat">${opt(map.cat, true)}</select></div>
        <div class="field"><label for="m-sign">Spending shows as</label><select id="m-sign" data-map="sign">
          <option value="auto" ${map.sign === 'auto' ? 'selected' : ''}>Detect</option><option value="neg" ${map.sign === 'neg' ? 'selected' : ''}>Negative numbers</option><option value="pos" ${map.sign === 'pos' ? 'selected' : ''}>Positive numbers</option></select></div>
      </div>
    </fieldset>
    ${cats.length ? '' : '<p class="form-error">Add spending categories under Budget first, then come back to sort these.</p>'}
    <div class="table-scroll csv-groups"><table class="sheet sheet-tight">
      <thead><tr><th scope="col">${map.cat >= 0 ? 'Bank category' : 'Merchant'}</th><th scope="col" class="num">Total</th><th scope="col">Counts toward</th></tr></thead>
      <tbody>${list.slice(0, 200).map((g) => `<tr><th scope="row">${esc(g.key)}<span class="row-sub">${g.count} charge${g.count > 1 ? 's' : ''}</span></th><td class="num">${money(g.total, { cents: true })}</td>
        <td><select data-assign="${esc(g.key)}" aria-label="Category for ${esc(g.key)}"><option value="">Leave out</option>${cats.map((c) => `<option value="${c.id}" ${parsed.assign[g.key] === c.id ? 'selected' : ''}>${esc(c.name)}${s.settings.household ? ` (${c.owner === 'J' ? 'joint' : esc(s.settings.names[c.owner])})` : ''}</option>`).join('')}</select></td></tr>`).join('')}</tbody>
    </table></div>
    ${Object.keys(totals).length ? `<div class="csv-result">
      <h3 class="ci-sub">Totals to apply</h3>
      <dl class="ladder ladder-plain">${cats.filter((c) => totals[c.id]).map((c) => `<div><dt>${esc(c.name)}</dt><dd>${money(totals[c.id], { cents: true })}</dd></div>`).join('')}</dl>
      <div class="btn-row"><button type="button" class="btn" data-csv-apply="replace">Replace spent amounts</button><button type="button" class="btn-text" data-csv-apply="add">Add to spent amounts</button></div>
    </div>` : ''}`;

  work.querySelectorAll('[data-map]').forEach((el) => el.addEventListener('change', () => {
    parsed.map[el.dataset.map] = el.dataset.map === 'sign' ? el.value : Number(el.value);
    parsed.assign = map.cat !== parsed.map.cat ? {} : parsed.assign;
    renderWork();
  }));
  work.querySelectorAll('[data-assign]').forEach((el) => el.addEventListener('change', () => { parsed.assign[el.dataset.assign] = el.value; renderWork(); work.querySelector(`[data-assign="${CSS.escape(el.dataset.assign)}"]`)?.focus(); }));
  work.querySelectorAll('[data-csv-apply]').forEach((el) => el.addEventListener('click', () => {
    const mode = el.dataset.csvApply;
    store.update((st) => {
      for (const v of st.variable) if (totals[v.id]) v.actual = Math.round(((mode === 'add' ? v.actual : 0) + totals[v.id]) * 100) / 100;
    });
    parsed = null;
    document.getElementById('dlg').close();
    toast('Category totals updated. The CSV itself wasn’t saved.');
  }));
}
