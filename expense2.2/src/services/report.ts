import { Currency, formatMoney } from '../domain/money';
import { longDate, shortDate } from '../domain/dates';
import type { Report } from '../domain/report';

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const pct = (x: number) => `${(x * 100).toFixed(x >= 0.1 || x <= -0.1 ? 0 : 1)}%`;
const PALETTE = ['#E0266F', '#14A3A8', '#F08A2C', '#7B5BE0', '#3B82F6', '#94A3B8'];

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
    ? `<rect x="${(i * step + step * 0.15).toFixed(2)}" y="${(H - (d.expense / max) * H).toFixed(2)}" width="${(step * 0.7).toFixed(2)}" height="${((d.expense / max) * H).toFixed(2)}" rx="${Math.min(3, step * 0.3).toFixed(2)}" fill="#E0266F"/>` : '').join('');
  return `<div class="muted">Highest day: ${money(max === 1 && !r.peak ? 0 : max)}</div><svg width="100%" viewBox="0 0 ${W} ${H + 2}">${rects}<line x1="0" x2="${W}" y1="${H + 1}" y2="${H + 1}" stroke="#D5D8E6"/></svg><div class="axis"><span>${shortDate(r.range.from)}</span><span>${shortDate(r.range.to)}</span></div>`;
}

/** columns: [heading, right-aligned?]. Cells must already be escaped. */
const table = (columns: [string, boolean?][], rows: string[][], foot?: string[]) => {
  const cells = (row: string[], tag: string) => row.map((v, i) => `<${tag}${columns[i][1] ? ' class="r"' : ''}>${v}</${tag}>`).join('');
  return `<table><thead><tr>${cells(columns.map((c) => c[0]), 'th')}</tr></thead><tbody>${rows.map((x) => `<tr>${cells(x, 'td')}</tr>`).join('')}${foot ? `<tr class="total">${cells(foot, 'td')}</tr>` : ''}</tbody></table>`;
};

export function reportHtml(r: Report, currency: Currency, generated = new Date()) {
  const money = (n: number) => formatMoney(n, currency);
  const s = r.summary;
  const count = (type: string) => { const n = r.rows.filter((x) => x.type === type).length; return `${n} ${n === 1 ? 'entry' : 'entries'}`; };
  const card = (name: string, value: string, note: string, cls = '') => `<div class="card ${cls}"><span>${name}</span><b>${value}</b><small>${note}</small></div>`;
  const category = (title: string, list: Report['expenses'], total: number) => list.length ? `<section class="${list.length <= 20 ? 'keep' : ''}"><h2>${title}</h2>${table(
    [['Category'], ['Entries', true], ['Share', true], ['Amount', true]],
    list.map((c) => [`<i class="dot" style="background:${c.color}"></i>${esc(c.name)}`, String(c.count), pct(c.share), money(c.total)]),
    ['Total', String(list.reduce((n, c) => n + c.count, 0)), '100%', money(total)])}</section>` : '';

  return `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><style>
@page{size:A4;margin:14mm 12mm}
*{box-sizing:border-box;-webkit-print-color-adjust:exact;print-color-adjust:exact}
body{margin:0;font-family:Roboto,Helvetica,Arial,sans-serif;color:#1A1C2B;font-size:11px;line-height:1.45}
header{background:linear-gradient(120deg,#8E0D46,#D42A6C);color:#fff;border-radius:16px;padding:20px 22px;display:flex;justify-content:space-between;align-items:flex-end}
header h1{margin:2px 0 0;font-size:24px}header p{margin:0;opacity:.9}header .right{text-align:right}
.cards{display:flex;gap:10px;margin:12px 0}
.card{flex:1;border-radius:14px;background:#F4F5FA;padding:12px 14px;border-top:4px solid #7B5BE0}
.card span,.card small{display:block;color:#545A73}.card b{display:block;font-size:17px;margin:3px 0;white-space:nowrap}
.in{border-color:#14A3A8}.out{border-color:#E0266F}.net{border-color:#16A34A}
h2{font-size:14px;margin:18px 0 8px;break-after:avoid}
section{break-inside:auto}.keep{break-inside:avoid}
.split{display:flex;gap:28px;align-items:center}.legend{flex:1}
.leg{display:flex;align-items:center;gap:8px;padding:4px 0;border-bottom:1px solid #ECEDF4}.leg span{flex:1}.leg em{width:42px;text-align:right;color:#545A73;font-style:normal}
.leg i,.dot{display:inline-block;width:9px;height:9px;border-radius:3px;margin-right:6px}
.muted{color:#545A73}.axis{display:flex;justify-content:space-between;color:#545A73}
table{width:100%;border-collapse:collapse}
th{background:#F4F5FA;color:#545A73;text-align:left;font-size:10px;text-transform:uppercase;letter-spacing:.4px;padding:7px 8px}
td{padding:6px 8px;border-bottom:1px solid #ECEDF4;vertical-align:top;overflow-wrap:anywhere}
tr{break-inside:avoid}thead{display:table-header-group}
.r{text-align:right;white-space:nowrap}.total td{font-weight:700;background:#FBE7EF;border:0}
.plus{color:#08702F}.minus{color:#B00E18}
footer{margin-top:18px;color:#7A8099;font-size:9px;text-align:center}
</style></head><body>
<header><div><p>ExpenseFlow</p><h1>Financial report</h1><p>${longDate(r.range.from)} to ${longDate(r.range.to)}</p></div><div class="right"><p>Currency: ${currency}</p><p>Generated ${longDate(`${generated.getFullYear()}-${String(generated.getMonth() + 1).padStart(2, '0')}-${String(generated.getDate()).padStart(2, '0')}`)}</p></div></header>
<div class="cards">${card('Income', money(s.income), count('income'), 'in')}${card('Expenses', money(s.expense), count('expense'), 'out')}${card('Net savings', money(s.savings), r.savingsRate === null ? 'No income recorded' : `${pct(r.savingsRate)} of income`, 'net')}${card('Daily average', money(r.averageDaily), `over ${r.days} days`)}</div>
${r.rows.length === 0 ? '<p class="muted">No transactions were recorded in this period.</p>' : ''}
${s.expense ? `<div class="keep"><h2>Where the money went</h2>${donut(r, money)}</div><div class="keep"><h2>Daily spending</h2>${bars(r, money)}</div>` : ''}
${r.budgets.length ? `<section><h2>Budget performance</h2>${table([['Budget'], ['Limit', true], ['Spent', true], ['Remaining', true], ['Used', true]],
  r.budgets.map((b) => [esc(b.name), money(b.limit), money(b.spent), `<span class="${b.remaining < 0 ? 'minus' : 'plus'}">${money(b.remaining)}</span>`, pct(b.used)]))}</section>` : ''}
${category('Expenses by category', r.expenses, s.expense)}
${category('Income by category', r.incomes, s.income)}
<section class="keep"><h2>Accounts</h2>${table([['Account'], ['Opening', true], ['Money in', true], ['Money out', true], ['Closing', true]],
  r.accounts.map((a) => [esc(a.name), money(a.opening), money(a.moneyIn), money(a.moneyOut), money(a.closing)]))}<p class="muted">Money in and out include transfers between your accounts.</p></section>
${r.rows.length ? `<section><h2>All transactions</h2>${table([['Date'], ['Details'], ['Category'], ['Account'], ['Amount', true]],
  r.rows.map((t) => [
    `${shortDate(t.date)}<br><span class="muted">${t.time}</span>`,
    `${esc(t.description || (t.type === 'transfer' ? 'Transfer' : t.category))}${t.notes ? `<br><span class="muted">${esc(t.notes)}</span>` : ''}`,
    esc(t.category || 'Transfer'),
    esc(t.toAccount ? `${t.account} → ${t.toAccount}` : t.account),
    `<span class="${t.type === 'income' ? 'plus' : t.type === 'expense' ? 'minus' : ''}">${t.type === 'income' ? '+' : t.type === 'expense' ? '-' : ''}${money(t.amount)}</span>`,
  ]))}</section>` : ''}
<footer>Created on this device by ExpenseFlow. This is a personal record, not a bank statement.</footer>
</body></html>`;
}
