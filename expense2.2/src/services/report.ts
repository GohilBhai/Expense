import { Currency, formatMoney } from '../domain/money';
import { longDate, monthLabel, shortDate } from '../domain/dates';
import type { Report } from '../domain/report';

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const pct = (x: number) => `${(x * 100).toFixed(x >= 0.1 || x <= -0.1 ? 0 : 1)}%`;
const PALETTE = ['#6A45F0', '#0E9F7A', '#D9482A', '#E07B12', '#3B82F6', '#94A3B8'];

function donut(r: Report, money: (n: number) => string) {
  const top = r.expenses.slice(0, 5).map((c) => ({ name: c.name, total: c.total }));
  const rest = r.expenses.slice(5).reduce((n, c) => n + c.total, 0);
  if (rest) top.push({ name: 'Others', total: rest });
  let offset = 0;
  const C = 2 * Math.PI * 60;
  const rings = top.map((c, i) => {
    const len = (c.total / r.summary.expense) * C;
    const ring = `<circle cx="80" cy="80" r="60" fill="none" stroke="${PALETTE[i]}" stroke-width="26" stroke-dasharray="${len} ${C - len}" stroke-dashoffset="${-offset}" transform="rotate(-90 80 80)"/>`;
    offset += len;
    return ring;
  }).join('');
  const legend = top.map((c, i) => `<div class="leg"><i style="background:${PALETTE[i]}"></i><span>${esc(c.name)}</span><b>${money(c.total)}</b><em>${pct(c.total / r.summary.expense)}</em></div>`).join('');
  return `<div class="split"><svg width="160" height="160" viewBox="0 0 160 160">${rings}</svg><div class="legend">${legend}</div></div>`;
}

function bars(r: Report, money: (n: number) => string) {
  const max = Math.max(1, ...r.daily.map((d) => d.expense));
  const W = 680, H = 110, step = W / r.daily.length;
  const rects = r.daily.map((d, i) => d.expense
    ? `<rect x="${(i * step + step * 0.15).toFixed(2)}" y="${(H - (d.expense / max) * H).toFixed(2)}" width="${(step * 0.7).toFixed(2)}" height="${((d.expense / max) * H).toFixed(2)}" rx="${Math.min(3, step * 0.3).toFixed(2)}" fill="#6A45F0"/>` : '').join('');
  return `<div class="muted">Highest day: ${money(max === 1 && !r.peak ? 0 : max)}</div><svg width="100%" viewBox="0 0 ${W} ${H + 2}">${rects}<line x1="0" x2="${W}" y1="${H + 1}" y2="${H + 1}" stroke="#D5D8E6"/></svg><div class="axis"><span>${shortDate(r.range.from)}</span><span>${shortDate(r.range.to)}</span></div>`;
}

/** columns: [heading, right-aligned?]. Cells must already be escaped. */
const table = (columns: [string, boolean?][], rows: string[][], foot?: string[]) => {
  const cells = (row: string[], tag: string) => row.map((v, i) => `<${tag}${columns[i][1] ? ' class="r"' : ''}>${v}</${tag}>`).join('');
  return `<table><thead><tr>${cells(columns.map((c) => c[0]), 'th')}</tr></thead><tbody>${rows.map((x) => `<tr>${cells(x, 'td')}</tr>`).join('')}${foot ? `<tr class="total">${cells(foot, 'td')}</tr>` : ''}</tbody></table>`;
};

const CSS = `
@page{size:A4;margin:14mm 12mm}
*{box-sizing:border-box;-webkit-print-color-adjust:exact;print-color-adjust:exact}
body{margin:0;font-family:Roboto,Helvetica,Arial,sans-serif;color:#1F2240;font-size:11px;line-height:1.5}
.top{border-bottom:3px solid #6A45F0;padding-bottom:12px;margin-bottom:14px;display:flex;justify-content:space-between;align-items:flex-end;gap:16px}
.brand{color:#6A45F0;font-weight:700;letter-spacing:1.5px;font-size:10px;text-transform:uppercase}
h1{margin:3px 0 2px;font-size:25px;line-height:1.2;overflow-wrap:anywhere}
.sub{color:#5A5F7D;font-size:12px}
.meta{text-align:right;color:#5A5F7D;font-size:10.5px;line-height:1.6;flex:none}.meta b{color:#1F2240}
.cards{display:flex;gap:10px;margin:12px 0 4px}
.card{flex:1;border-radius:12px;background:#F5F4FB;padding:11px 13px;border-top:4px solid #6A45F0}
.card span,.card small{display:block;color:#5A5F7D}.card b{display:block;font-size:16px;margin:3px 0;white-space:nowrap}
.in{border-color:#0E9F7A}.out{border-color:#D9482A}.net{border-color:#6A45F0}.avg{border-color:#E07B12}
h2{font-size:13.5px;margin:20px 0 8px;padding-bottom:5px;border-bottom:1px solid #DCDAEC;break-after:avoid;color:#1F2240}
h2 .n{display:inline-block;background:#6A45F0;color:#fff;border-radius:50%;width:19px;height:19px;text-align:center;line-height:19px;font-size:10px;margin-right:8px}
.month{break-before:page}
.mhead{background:#6A45F0;color:#fff;border-radius:12px;padding:13px 18px;display:flex;justify-content:space-between;align-items:center;margin-bottom:6px}
.mhead h1{font-size:20px;margin:0;color:#fff}.mhead span{opacity:.9}
section{break-inside:auto}.keep{break-inside:avoid}
.split{display:flex;gap:28px;align-items:center}.legend{flex:1}
.leg{display:flex;align-items:center;gap:8px;padding:4px 0;border-bottom:1px solid #ECEBF5}.leg span{flex:1}.leg em{width:42px;text-align:right;color:#5A5F7D;font-style:normal}
.leg i,.dot{display:inline-block;width:9px;height:9px;border-radius:3px;margin-right:6px}
.muted{color:#5A5F7D}.axis{display:flex;justify-content:space-between;color:#5A5F7D}
table{width:100%;border-collapse:collapse}
th{background:#F5F4FB;color:#5A5F7D;text-align:left;font-size:9.5px;text-transform:uppercase;letter-spacing:.4px;padding:7px 8px;border-bottom:1px solid #DCDAEC}
td{padding:6px 8px;border-bottom:1px solid #ECEBF5;vertical-align:top;overflow-wrap:anywhere}
tr{break-inside:avoid}thead{display:table-header-group}
.r{text-align:right;white-space:nowrap}.total td{font-weight:700;background:#EEEAFE;border:0}
.plus{color:#08702F}.minus{color:#B0261C}
.note{margin:6px 0 0;color:#5A5F7D;font-size:10px}
footer{margin-top:22px;padding-top:8px;border-top:1px solid #DCDAEC;color:#7A7F9C;font-size:9px;text-align:center}
`;

const today = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const card = (name: string, value: string, note: string, cls = '') => `<div class="card ${cls}"><span>${name}</span><b>${value}</b><small>${note}</small></div>`;
const wrap = (title: string, inner: string, generated: Date) => `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><style>${CSS}</style></head><body>${inner}<footer>Created on this device by ExpenseFlow on ${longDate(today(generated))}. This is a personal record, not a bank statement.</footer></body></html>`;
const preparedFor = (r: { owner: string; accountName?: string }) => (r.owner ? `<div>Prepared for <b>${esc(r.owner)}</b></div>` : '') + (r.accountName ? `<div>Account <b>${esc(r.accountName)}</b></div>` : '');
const reportTitle = (r: Report) => r.personal ? `${esc(r.scopeName)}: report` : r.scope === 'family' ? 'Family report' : 'Financial report';

/** The numbered sections of one period. `n` continues the numbering. */
function periodSections(r: Report, currency: Currency) {
  const money = (n: number) => formatMoney(n, currency);
  const s = r.summary;
  let n = 0;
  const h = (title: string) => `<h2><span class="n">${++n}</span>${title}</h2>`;
  const count = (type: string) => { const c = r.rows.filter((x) => x.type === type).length; return `${c} ${c === 1 ? 'entry' : 'entries'}`; };
  const category = (title: string, list: Report['expenses'], total: number) => list.length ? `<section class="${list.length <= 20 ? 'keep' : ''}">${h(title)}${table(
    [['Category'], ['Entries', true], ['Share', true], ['Amount', true]],
    list.map((c) => [`<i class="dot" style="background:${c.color}"></i>${esc(c.name)}`, String(c.count), pct(c.share), money(c.total)]),
    ['Total', String(list.reduce((x, c) => x + c.count, 0)), '100%', money(total)])}</section>` : '';
  return `<div class="cards">${card('Income', money(s.income), count('income'), 'in')}${card('Expenses', money(s.expense), count('expense'), 'out')}${card('Net savings', money(s.savings), r.savingsRate === null ? 'No income recorded' : `${pct(r.savingsRate)} of income`, 'net')}${card('Daily average', money(r.averageDaily), `spending over ${r.days} days`, 'avg')}</div>
${r.rows.length === 0 ? '<p class="muted">No transactions were recorded in this period.</p>' : ''}
${s.expense ? `<div class="keep">${h('Where the money went')}${donut(r, money)}</div><div class="keep">${h('Daily spending')}${bars(r, money)}</div>` : ''}
${r.family.length ? `<section class="keep">${h('Family summary')}${table([['Member'], ['Entries', true], ['Income', true], ['Expenses', true], ['Net', true], ['Balance to date', true]],
  r.family.map((m) => [`${esc(m.name)}${m.group ? `<br><span class="muted">${esc(m.group)}</span>` : ''}`, String(m.count), money(m.income), money(m.expense), money(m.savings), money(m.balance)]))}</section>` : ''}
${r.scope === 'family' ? r.family.filter((m) => m.categories.length).map((m) => `<section class="keep">${h(`${esc(m.name)}: spending by category`)}${table([['Category'], ['Amount', true]], m.categories.map((c) => [esc(c.name), money(c.total)]), ['Total', money(m.expense)])}</section>`).join('') : ''}
${r.budgets.length ? `<section>${h('Budget performance')}${table([['Budget'], ['Limit', true], ['Spent', true], ['Remaining', true], ['Used', true]],
  r.budgets.map((b) => [esc(b.name), money(b.limit), money(b.spent), `<span class="${b.remaining < 0 ? 'minus' : 'plus'}">${money(b.remaining)}</span>`, pct(b.used)]))}</section>` : ''}
${category('Expenses by category', r.expenses, s.expense)}
${category('Income by category', r.incomes, s.income)}
${r.personal ? '' : `<section class="keep">${h('Accounts')}${table([['Account'], ['Opening', true], ['Money in', true], ['Money out', true], ['Closing', true]],
  r.accounts.map((a) => [esc(a.name), money(a.opening), money(a.moneyIn), money(a.moneyOut), money(a.closing)]))}<p class="note">Money in and out include transfers between your accounts.</p></section>`}
${r.rows.length ? `<section>${h(`All transactions (${r.rows.length})`)}${table([['Date'], ['Details'], ['Category'], ['Account'], ['Amount', true]],
  r.rows.map((t) => [
    `${shortDate(t.date)}<br><span class="muted">${t.time}</span>`,
    `${esc(t.description || (t.type === 'transfer' ? 'Transfer' : t.category))}${t.notes ? `<br><span class="muted">${esc(t.notes)}</span>` : ''}`,
    `${esc(t.category || 'Transfer')}${r.family.length ? `<br><span class="muted">${esc(t.member)}</span>` : ''}`,
    esc(t.toAccount ? `${t.account} → ${t.toAccount}` : t.account),
    `<span class="${t.type === 'income' ? 'plus' : t.type === 'expense' ? 'minus' : ''}">${t.type === 'income' ? '+' : t.type === 'expense' ? '-' : ''}${money(t.amount)}</span>`,
  ]))}</section>` : ''}`;
}

export function reportHtml(r: Report, currency: Currency, generated = new Date()) {
  return wrap('Report', `<div class="top"><div><div class="brand">ExpenseFlow</div><h1>${reportTitle(r)}</h1><div class="sub">${longDate(r.range.from)} to ${longDate(r.range.to)}</div></div><div class="meta">${preparedFor(r)}<div>Currency <b>${currency}</b></div><div>Generated <b>${longDate(today(generated))}</b></div></div></div>${periodSections(r, currency)}`, generated);
}

/** One PDF for several periods (usually months): an overview first, then every period in order. */
export function multiReportHtml(reports: Report[], currency: Currency, generated = new Date()) {
  const money = (x: number) => formatMoney(x, currency);
  const first = reports[0], last = reports[reports.length - 1];
  const sum = reports.reduce((a, r) => ({ income: a.income + r.summary.income, expense: a.expense + r.summary.expense, entries: a.entries + r.rows.length }), { income: 0, expense: 0, entries: 0 });
  const net = sum.income - sum.expense;
  const days = reports.reduce((x, r) => x + r.days, 0);
  const label = (r: Report) => monthLabel(r.range.from);
  const merged = new Map<string, { name: string; color: string; total: number; count: number }>();
  for (const r of reports) for (const c of r.expenses) { const m = merged.get(c.name) ?? { name: c.name, color: c.color, total: 0, count: 0 }; m.total += c.total; m.count += c.count; merged.set(c.name, m); }
  const topCats = [...merged.values()].sort((a, b) => b.total - a.total);
  const overview = `<div class="cards">${card('Income', money(sum.income), 'all selected months', 'in')}${card('Expenses', money(sum.expense), 'all selected months', 'out')}${card('Net savings', money(net), sum.income ? `${pct(net / sum.income)} of income` : 'No income recorded', 'net')}${card('Daily average', money(Math.round(sum.expense / Math.max(1, days))), `spending over ${days} days`, 'avg')}</div>
<section><h2><span class="n">1</span>Month by month</h2>${table([['Month'], ['Entries', true], ['Income', true], ['Expenses', true], ['Net', true]],
  reports.map((r) => [label(r), String(r.rows.length), money(r.summary.income), money(r.summary.expense), `<span class="${r.summary.savings < 0 ? 'minus' : 'plus'}">${money(r.summary.savings)}</span>`]),
  ['Total', String(sum.entries), money(sum.income), money(sum.expense), money(net)])}</section>
${topCats.length ? `<section><h2><span class="n">2</span>Spending by category, all months</h2>${table([['Category'], ['Entries', true], ['Share', true], ['Amount', true]],
  topCats.map((c) => [`<i class="dot" style="background:${c.color}"></i>${esc(c.name)}`, String(c.count), pct(c.total / sum.expense), money(c.total)]), ['Total', String(topCats.reduce((x, c) => x + c.count, 0)), '100%', money(sum.expense)])}</section>` : ''}`;
  const months = reports.map((r) => `<div class="month"><div class="mhead"><h1>${label(r)}</h1><span>${longDate(r.range.from)} to ${longDate(r.range.to)}</span></div>${periodSections(r, currency)}</div>`).join('');
  const kind = `${reports.length}-month report`;
  const title = first.personal ? `${esc(first.scopeName)}: ${kind}` : first.scope === 'family' ? `Family ${kind}` : `Financial ${kind}`;
  return wrap('Report', `<div class="top"><div><div class="brand">ExpenseFlow</div><h1>${title}</h1><div class="sub">${label(first)} to ${label(last)} · ${reports.length} ${reports.length === 1 ? 'month' : 'months'}</div></div><div class="meta">${preparedFor(first)}<div>Currency <b>${currency}</b></div><div>Generated <b>${longDate(today(generated))}</b></div></div></div>${overview}${months}`, generated);
}
