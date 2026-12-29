import { boardsInRow, FRAMES } from "../boards/layout";
import type { ExamplePage } from "../example-types";

const STYLES = `
:root{--ink:#14213d;--muted:#6b7280;--line:#eceef2;--bg:#f4f6f9;--green:#16a34a;--red:#dc2626;--teal:#0d9488}
.app{height:100%;display:flex;flex-direction:column;gap:20px;padding:32px 40px;background:var(--bg);color:var(--ink)}
.head{display:flex;justify-content:space-between;align-items:flex-end}
.head h1{font-size:28px;letter-spacing:-.02em}
.head p{margin-top:4px;color:var(--muted);font-size:14px}
.month{padding:9px 16px;border-radius:10px;background:#fff;font-size:14px;font-weight:600;box-shadow:0 1px 2px rgba(20,33,61,.06)}
.grid{flex:1;display:grid;grid-template-columns:1.2fr 1fr 1fr;grid-template-rows:auto 1fr;gap:20px;min-height:0}
.card{padding:22px 24px;border-radius:18px;background:#fff;box-shadow:0 1px 2px rgba(20,33,61,.05);display:flex;flex-direction:column;min-height:0}
.card h3{font-size:14px;font-weight:600;color:var(--muted)}
.big{margin-top:10px;font-size:40px;font-weight:800;letter-spacing:-.03em;font-variant-numeric:tabular-nums}
.note{margin-top:6px;font-size:13px;font-weight:600}
.pos{color:var(--green)}.neg{color:var(--red)}
.hero{background:linear-gradient(135deg,#0f766e,#14213d);color:#fff}
.hero h3{color:rgba(255,255,255,.7)}
.split{display:flex;gap:28px;margin-top:20px;font-size:13px;opacity:.85}
.split b{display:block;font-size:18px;margin-top:4px}
.donut-wrap{display:flex;align-items:center;gap:24px;margin-top:16px;flex:1}
.legend{display:flex;flex-direction:column;gap:10px;font-size:13.5px;flex:1}
.legend div{display:flex;align-items:center;gap:10px}
.legend i{width:10px;height:10px;border-radius:3px}
.legend span{margin-left:auto;font-weight:600;font-variant-numeric:tabular-nums}
.budget{display:flex;flex-direction:column;gap:16px;margin-top:18px}
.budget-row .top{display:flex;justify-content:space-between;font-size:14px;font-weight:600}
.budget-row .top span{color:var(--muted);font-weight:500;font-variant-numeric:tabular-nums}
.meter{margin-top:8px;height:8px;border-radius:4px;background:var(--line);overflow:hidden}
.meter b{display:block;height:100%;border-radius:4px;background:var(--teal)}
.meter b.over{background:var(--red)}
.tx{margin-top:12px;font-size:14px}
.tx-row{display:grid;grid-template-columns:40px 1fr auto;align-items:center;gap:12px;padding:11px 0;border-top:1px solid var(--line)}
.tx-row:first-child{border-top:0}
.tx-row .ic{width:36px;height:36px;border-radius:10px;display:flex;align-items:center;justify-content:center;font-size:13px;font-weight:800}
.tx-row small{display:block;color:var(--muted);font-size:12px;margin-top:2px}
.tx-row b{font-variant-numeric:tabular-nums}
.goal{display:flex;align-items:center;gap:16px;margin-top:14px}
.ring{width:72px;height:72px;border-radius:50%;display:flex;align-items:center;justify-content:center;font-weight:800;font-size:15px}
.ring span{width:56px;height:56px;border-radius:50%;background:#fff;display:flex;align-items:center;justify-content:center}
.phone{height:100%;display:flex;flex-direction:column;gap:14px;padding:58px 18px 24px;background:var(--bg);color:var(--ink)}`;

const SPENDING_DONUT = `<svg width="220" height="220" viewBox="0 0 42 42"><circle cx="21" cy="21" r="15.9" fill="none" stroke="#eceef2" stroke-width="6"/>
<circle cx="21" cy="21" r="15.9" fill="none" stroke="#0d9488" stroke-width="6" stroke-dasharray="38 62" stroke-dashoffset="25"/>
<circle cx="21" cy="21" r="15.9" fill="none" stroke="#f59e0b" stroke-width="6" stroke-dasharray="22 78" stroke-dashoffset="87"/>
<circle cx="21" cy="21" r="15.9" fill="none" stroke="#6366f1" stroke-width="6" stroke-dasharray="17 83" stroke-dashoffset="65"/>
<circle cx="21" cy="21" r="15.9" fill="none" stroke="#f43f5e" stroke-width="6" stroke-dasharray="13 87" stroke-dashoffset="48"/>
<circle cx="21" cy="21" r="15.9" fill="none" stroke="#94a3b8" stroke-width="6" stroke-dasharray="10 90" stroke-dashoffset="35"/></svg>`;

const CATEGORIES = [
  ["#0d9488", "Housing", "$1,520"],
  ["#f59e0b", "Food", "$880"],
  ["#6366f1", "Transport", "$680"],
  ["#f43f5e", "Fun", "$520"],
  ["#94a3b8", "Other", "$400"],
] as const;

const LEGEND = CATEGORIES.map(
  ([colour, name, amount]) =>
    `<div><i style="background:${colour}"></i>${name}<span>${amount}</span></div>`,
).join("");

const BUDGETS = [
  ["Groceries", "$412 of $500", 82, false],
  ["Eating out", "$236 of $200", 100, true],
  ["Transport", "$180 of $300", 60, false],
  ["Books", "$34 of $60", 57, false],
] as const;

const BUDGET_ROWS = BUDGETS.map(
  ([name, used, width, over]) =>
    `<div class="budget-row"><div class="top">${name}<span>${used}</span></div><div class="meter"><b class="${over ? "over" : ""}" style="width:${width}%"></b></div></div>`,
).join("");

const TRANSACTIONS = `<div class="tx">
<div class="tx-row"><span class="ic" style="background:#ccfbf1;color:#0f766e">G</span><div>Green Basket<small>Groceries, today</small></div><b class="neg">-$64.20</b></div>
<div class="tx-row"><span class="ic" style="background:#e0e7ff;color:#4338ca">S</span><div>Salary<small>Income, Nov 10</small></div><b class="pos">+$4,850.00</b></div>
<div class="tx-row"><span class="ic" style="background:#fef3c7;color:#b45309">M</span><div>Metro card<small>Transport, Nov 9</small></div><b class="neg">-$30.00</b></div>
<div class="tx-row"><span class="ic" style="background:#ffe4e6;color:#be123c">C</span><div>Cinema<small>Fun, Nov 8</small></div><b class="neg">-$22.50</b></div>
</div>`;

const DESKTOP = `<div class="app"><div class="head"><div><h1>Money</h1><p>Household budget, shared with Sam</p></div><span class="month">November 2026</span></div>
<div class="grid">
<div class="card hero"><h3>Net worth</h3><div class="big">$86,420</div><div class="note" style="color:#99f6e4">+$1,940 this month</div><div class="split"><div>Cash<b>$12,300</b></div><div>Investments<b>$71,880</b></div><div>Debt<b>-$2,240</b></div></div></div>
<div class="card"><h3>Spent this month</h3><div class="big">$4,000</div><div class="note neg">$310 more than October</div></div>
<div class="card"><h3>Emergency fund</h3><div class="goal"><div class="ring" style="background:conic-gradient(#0d9488 0 68%,#eceef2 0)"><span>68%</span></div><div><b>$8,160 of $12,000</b><div class="note" style="color:#6b7280;font-weight:500">On track for April</div></div></div></div>
<div class="card"><h3>Where it went</h3><div class="donut-wrap">${SPENDING_DONUT}<div class="legend">${LEGEND}</div></div></div>
<div class="card"><h3>Budgets</h3><div class="budget">${BUDGET_ROWS}</div></div>
<div class="card"><h3>Recent</h3>${TRANSACTIONS}</div>
</div></div>`;

const MOBILE = `<div class="phone"><div class="head"><div><h1 style="font-size:24px">Money</h1><p>November</p></div></div>
<div class="card hero"><h3>Net worth</h3><div class="big" style="font-size:34px">$86,420</div><div class="note" style="color:#99f6e4">+$1,940 this month</div></div>
<div class="card"><h3>Budgets</h3><div class="budget">${BUDGET_ROWS}</div></div>
<div class="card" style="flex:1"><h3>Recent</h3>${TRANSACTIONS}</div></div>`;

export const FINANCE_DASHBOARD: ExamplePage = {
  key: "canvas-finance-dashboard",
  title: "Money dashboard",
  parent: "home",
  content: boardsInRow(STYLES, [
    { id: "desktop", title: "Desktop", ...FRAMES.desktop, html: DESKTOP },
    { id: "mobile", title: "Mobile", ...FRAMES.mobile, html: MOBILE },
  ]),
};
