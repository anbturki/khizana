import { boardsInRow, FRAMES } from "../boards/layout";
import type { ExamplePage } from "../example-types";

const STYLES = `
:root{--bg:#0a0d14;--panel:#121826;--panel-2:#182033;--line:#232c40;--text:#e6e9f2;--muted:#8a93a8;--violet:#a78bfa;--cyan:#22d3ee;--green:#34d399;--rose:#fb7185;--amber:#fbbf24}
.app{height:100%;display:flex;background:var(--bg);color:var(--text)}
.side{width:232px;padding:24px 16px;display:flex;flex-direction:column;gap:4px;background:#0d111b;border-right:1px solid var(--line)}
.brand{display:flex;align-items:center;gap:10px;padding:0 10px 22px;font-weight:700;font-size:17px}
.brand i{width:26px;height:26px;border-radius:8px;background:conic-gradient(from 200deg,var(--violet),var(--cyan),var(--violet))}
.nav-item{padding:10px 12px;border-radius:10px;font-size:14px;color:var(--muted)}
.nav-item.on{background:var(--panel-2);color:var(--text)}
.main{flex:1;display:flex;flex-direction:column;padding:28px 36px;gap:22px;min-width:0}
.top{display:flex;align-items:center;justify-content:space-between}
.top h1{font-size:24px;letter-spacing:-.01em}
.top p{margin-top:4px;font-size:13px;color:var(--muted)}
.range{display:flex;gap:4px;padding:4px;border-radius:10px;background:var(--panel);font-size:13px}
.range span{padding:7px 14px;border-radius:7px;color:var(--muted)}
.range span.on{background:var(--panel-2);color:var(--text)}
.kpis{display:grid;grid-template-columns:repeat(4,1fr);gap:16px}
.kpi{padding:18px 20px;border-radius:16px;background:var(--panel)}
.kpi .label{font-size:12.5px;color:var(--muted)}
.kpi .value{margin-top:8px;font-size:30px;font-weight:700;letter-spacing:-.02em}
.kpi .delta{margin-top:6px;font-size:12.5px;font-weight:600}
.up{color:var(--green)}.down{color:var(--rose)}
.row{flex:1;display:grid;grid-template-columns:2fr 1fr;gap:16px;min-height:0}
.panel{padding:20px 22px;border-radius:16px;background:var(--panel);display:flex;flex-direction:column;min-height:0}
.panel h3{font-size:14px;font-weight:600}
.panel .sub{margin-top:3px;font-size:12px;color:var(--muted)}
.legend{display:flex;gap:16px;font-size:12px;color:var(--muted);margin-top:10px}
.legend i{display:inline-block;width:10px;height:3px;border-radius:2px;margin-right:6px;vertical-align:middle}
.chart{flex:1;margin-top:12px}
.bars{display:flex;flex-direction:column;gap:14px;margin-top:18px}
.bar-row{display:grid;grid-template-columns:90px 1fr 48px;align-items:center;gap:12px;font-size:13px}
.track{height:8px;border-radius:4px;background:var(--panel-2);overflow:hidden}
.track b{display:block;height:100%;border-radius:4px;background:linear-gradient(90deg,var(--violet),var(--cyan))}
.num{text-align:right;color:var(--muted);font-variant-numeric:tabular-nums}
.table{margin-top:14px;font-size:13px}
.tr{display:grid;grid-template-columns:2fr 1fr 1fr 1fr;padding:11px 0;border-top:1px solid var(--line)}
.tr.head{color:var(--muted);font-size:12px;border-top:0}
.pill{display:inline-block;padding:2px 8px;border-radius:6px;font-size:11.5px;font-weight:600}
.p-green{background:rgba(52,211,153,.12);color:var(--green)}.p-amber{background:rgba(251,191,36,.12);color:var(--amber)}.p-rose{background:rgba(251,113,133,.12);color:var(--rose)}
.phone{height:100%;display:flex;flex-direction:column;gap:14px;padding:58px 18px 0;background:var(--bg);color:var(--text)}
.phone .kpis{grid-template-columns:1fr 1fr;gap:10px}
.phone .kpi{padding:14px}
.phone .kpi .value{font-size:22px}
.tabs{margin-top:auto;display:flex;justify-content:space-around;padding:14px 0 30px;border-top:1px solid var(--line);font-size:11px;color:var(--muted)}
.tabs span.on{color:var(--violet)}`;

const AREA_CHART = `<svg class="chart" viewBox="0 0 640 220" preserveAspectRatio="none">
<defs><linearGradient id="fill" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="#a78bfa" stop-opacity=".35"/><stop offset="1" stop-color="#a78bfa" stop-opacity="0"/></linearGradient></defs>
<g stroke="#232c40" stroke-width="1"><path d="M0 55H640M0 110H640M0 165H640"/></g>
<path d="M0 170 L53 150 L107 160 L160 120 L213 128 L267 96 L320 104 L373 70 L427 82 L480 52 L533 60 L587 34 L640 40 V220 H0Z" fill="url(#fill)"/>
<path d="M0 170 L53 150 L107 160 L160 120 L213 128 L267 96 L320 104 L373 70 L427 82 L480 52 L533 60 L587 34 L640 40" fill="none" stroke="#a78bfa" stroke-width="2.5"/>
<path d="M0 186 L53 180 L107 176 L160 168 L213 160 L267 150 L320 148 L373 132 L427 128 L480 118 L533 110 L587 100 L640 96" fill="none" stroke="#22d3ee" stroke-width="2" stroke-dasharray="6 5"/>
</svg>`;

const CHANNELS = [
  ["Organic", 82, "41%"],
  ["Referral", 54, "27%"],
  ["Paid social", 30, "15%"],
  ["Email", 22, "11%"],
  ["Direct", 12, "6%"],
] as const;

const CHANNEL_BARS = CHANNELS.map(
  ([name, width, share]) =>
    `<div class="bar-row"><span>${name}</span><span class="track"><b style="width:${width}%"></b></span><span class="num">${share}</span></div>`,
).join("");

const KPIS = `<div class="kpis">
<div class="kpi"><div class="label">Monthly recurring revenue</div><div class="value">$48,210</div><div class="delta up">+12.4% vs last month</div></div>
<div class="kpi"><div class="label">Active accounts</div><div class="value">3,914</div><div class="delta up">+284 this month</div></div>
<div class="kpi"><div class="label">Churn</div><div class="value">2.1%</div><div class="delta down">+0.3 pts</div></div>
<div class="kpi"><div class="label">Avg. revenue per account</div><div class="value">$12.32</div><div class="delta up">+3.1%</div></div>
</div>`;

const DESKTOP = `<div class="app"><aside class="side"><div class="brand"><i></i>Northstar</div>
<span class="nav-item on">Overview</span><span class="nav-item">Revenue</span><span class="nav-item">Accounts</span><span class="nav-item">Funnels</span><span class="nav-item">Cohorts</span><span class="nav-item">Reports</span></aside>
<main class="main"><div class="top"><div><h1>Overview</h1><p>All workspaces, updated 4 minutes ago</p></div><div class="range"><span>7d</span><span class="on">30d</span><span>90d</span><span>12m</span></div></div>
${KPIS}
<div class="row"><div class="panel"><h3>Revenue</h3><div class="sub">Daily, last 30 days</div><div class="legend"><span><i style="background:#a78bfa"></i>This period</span><span><i style="background:#22d3ee"></i>Previous period</span></div>${AREA_CHART}</div>
<div class="panel"><h3>Signups by channel</h3><div class="sub">1,204 signups</div><div class="bars">${CHANNEL_BARS}</div></div></div>
<div class="panel" style="flex:none"><h3>Largest accounts</h3><div class="table">
<div class="tr head"><span>Account</span><span>Plan</span><span>MRR</span><span>Health</span></div>
<div class="tr"><span>Harbor Logistics</span><span>Company</span><span>$2,940</span><span><span class="pill p-green">Healthy</span></span></div>
<div class="tr"><span>Fennel and Co</span><span>Team</span><span>$1,180</span><span><span class="pill p-amber">Watch</span></span></div>
<div class="tr"><span>Arcadia Schools</span><span>Company</span><span>$1,050</span><span><span class="pill p-rose">At risk</span></span></div>
</div></div></main></div>`;

const MOBILE = `<div class="phone"><div class="top"><div><h1 style="font-size:22px">Overview</h1><p>Last 30 days</p></div></div>
${KPIS}
<div class="panel" style="flex:none;height:250px"><h3>Revenue</h3><div class="sub">+12.4% vs previous period</div>${AREA_CHART}</div>
<div class="tabs"><span class="on">Overview</span><span>Revenue</span><span>Accounts</span><span>More</span></div></div>`;

export const ANALYTICS_DASHBOARD: ExamplePage = {
  key: "canvas-analytics-dashboard",
  title: "Analytics dashboard, dark",
  parent: "projects",
  content: boardsInRow(STYLES, [
    { id: "desktop", title: "Desktop overview", ...FRAMES.desktop, html: DESKTOP },
    { id: "mobile", title: "Mobile overview", ...FRAMES.mobile, html: MOBILE },
  ]),
};
