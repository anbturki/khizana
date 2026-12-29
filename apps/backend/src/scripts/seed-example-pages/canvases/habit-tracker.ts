import { boardsInRow, FRAMES } from "../boards/layout";
import type { ExamplePage } from "../example-types";

const STYLES = `
:root{--ink:#1a1a2e;--muted:#7a7a8c;--bg:#fbf7f2;--card:#fff;--orange:#f97316;--green:#22c55e;--blue:#3b82f6;--purple:#a855f7}
.screen{height:100%;display:flex;flex-direction:column;padding:60px 20px 0;background:var(--bg);color:var(--ink)}
.hello{font-size:14px;color:var(--muted)}
.screen h1{margin-top:4px;font-size:28px;letter-spacing:-.02em}
.week{display:flex;justify-content:space-between;margin-top:20px}
.day{width:44px;padding:10px 0;border-radius:14px;text-align:center;font-size:12px;color:var(--muted)}
.day b{display:block;margin-top:4px;font-size:16px;color:var(--ink)}
.day.on{background:var(--ink);color:rgba(255,255,255,.7)}
.day.on b{color:#fff}
.habits{display:flex;flex-direction:column;gap:12px;margin-top:22px;flex:1}
.habit{display:flex;align-items:center;gap:14px;padding:16px;border-radius:20px;background:var(--card);box-shadow:0 1px 2px rgba(26,26,46,.05)}
.habit .dot{width:44px;height:44px;border-radius:14px;display:flex;align-items:center;justify-content:center}
.habit .name{flex:1;font-weight:600;font-size:15px}
.habit small{display:block;margin-top:3px;font-weight:400;font-size:12.5px;color:var(--muted)}
.tick{width:30px;height:30px;border-radius:50%;border:2px solid #e5e1da}
.tick.done{border:0;display:flex;align-items:center;justify-content:center}
.tabbar{display:flex;justify-content:space-around;align-items:center;padding:14px 0 32px;margin:0 -20px;background:#fff;font-size:11px;color:var(--muted)}
.tabbar .add{width:52px;height:52px;border-radius:18px;background:var(--orange);color:#fff;font-size:28px;font-weight:300;display:flex;align-items:center;justify-content:center;box-shadow:0 8px 20px rgba(249,115,22,.35)}
.tabbar span.on{color:var(--ink);font-weight:600}
.back{font-size:14px;color:var(--muted)}
.streak{margin-top:18px;padding:22px;border-radius:24px;background:linear-gradient(140deg,#fb923c,#f97316 50%,#ea580c);color:#fff}
.streak .n{font-size:56px;font-weight:800;letter-spacing:-.04em;line-height:1}
.streak p{margin-top:6px;opacity:.9;font-size:14px}
.heat{display:grid;grid-template-columns:repeat(7,1fr);gap:6px;margin-top:20px;padding:18px;border-radius:20px;background:#fff}
.heat i{aspect-ratio:1;border-radius:6px;background:#f1ede6}
.heat i.l1{background:#fed7aa}.heat i.l2{background:#fdba74}.heat i.l3{background:#f97316}
.stats{display:grid;grid-template-columns:1fr 1fr;gap:12px;margin-top:14px}
.stat{padding:16px;border-radius:18px;background:#fff}
.stat b{display:block;font-size:24px;letter-spacing:-.02em}
.stat span{font-size:12.5px;color:var(--muted)}
.form-label{margin-top:22px;font-size:13px;font-weight:600;color:var(--muted)}
.input{margin-top:8px;height:52px;display:flex;align-items:center;padding:0 16px;border-radius:16px;background:#fff;border:1px solid #ece7df;font-size:16px}
.chips{display:flex;flex-wrap:wrap;gap:8px;margin-top:8px}
.chip{padding:9px 14px;border-radius:12px;background:#fff;font-size:14px;font-weight:600;color:var(--muted)}
.chip.on{background:var(--ink);color:#fff}
.colors{display:flex;gap:12px;margin-top:10px}
.colors i{width:36px;height:36px;border-radius:12px}
.colors i.on{box-shadow:0 0 0 3px var(--bg),0 0 0 5px var(--ink)}
.save{margin:auto 0 36px;height:56px;border-radius:18px;background:var(--ink);color:#fff;display:flex;align-items:center;justify-content:center;font-weight:700}`;

const CHECK = `<svg width="30" height="30" viewBox="0 0 30 30"><circle cx="15" cy="15" r="15" fill="#22c55e"/><path d="M9 15.5l4 4 8-9" fill="none" stroke="#fff" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/></svg>`;

function habit(name: string, detail: string, colour: string, done: boolean): string {
  const tick = done ? `<span class="tick done">${CHECK}</span>` : `<span class="tick"></span>`;
  return `<div class="habit"><span class="dot" style="background:${colour}22"><svg width="20" height="20"><circle cx="10" cy="10" r="7" fill="${colour}"/></svg></span><div class="name">${name}<small>${detail}</small></div>${tick}</div>`;
}

const WEEK = [
  ["Mon", 9],
  ["Tue", 10],
  ["Wed", 11],
  ["Thu", 12],
  ["Fri", 13],
  ["Sat", 14],
  ["Sun", 15],
] as const;

const TODAY = `<div class="screen"><span class="hello">Thursday, November 12</span><h1>3 of 5 done today</h1>
<div class="week">${WEEK.map(([day, date]) => `<div class="day${date === 12 ? " on" : ""}">${day}<b>${date}</b></div>`).join("")}</div>
<div class="habits">${habit("Morning run", "5 km, 21 day streak", "#f97316", true)}${habit("Read 20 pages", "Deep Work, chapter 4", "#3b82f6", true)}${habit("No phone after 22:00", "Every night", "#a855f7", false)}${habit("Drink 2 litres", "1.4 of 2 litres", "#06b6d4", true)}${habit("Stretch", "10 minutes", "#22c55e", false)}</div>
<div class="tabbar"><span class="on">Today</span><span>Stats</span><span class="add">+</span><span>Journal</span><span>Profile</span></div></div>`;

const LEVELS = "0,1,2,3,3,2,1,2,3,3,0,1,3,3,2,3,3,3,1,0,2,3,3,3,2,3,3,1".split(",");
const HEAT = LEVELS.map((level) => `<i class="l${level}"></i>`).join("");

const DETAIL = `<div class="screen"><span class="back">&larr; Today</span><h1 style="margin-top:12px">Morning run</h1>
<div class="streak"><div class="n">21</div><p>day streak, your longest yet. Keep it going tomorrow at 06:30.</p></div>
<div class="heat">${HEAT}</div>
<div class="stats"><div class="stat"><b>86%</b><span>completion, 30 days</span></div><div class="stat"><b>112 km</b><span>this month</span></div><div class="stat"><b>06:41</b><span>average start</span></div><div class="stat"><b>4</b><span>missed this month</span></div></div></div>`;

const NEW_HABIT = `<div class="screen"><span class="back">Cancel</span><h1 style="margin-top:12px">New habit</h1>
<div class="form-label">Name</div><div class="input">Meditate</div>
<div class="form-label">How often</div><div class="chips"><span class="chip on">Every day</span><span class="chip">Weekdays</span><span class="chip">3 times a week</span><span class="chip">Custom</span></div>
<div class="form-label">Reminder</div><div class="input" style="justify-content:space-between">07:00<span style="color:#7a7a8c">after the run</span></div>
<div class="form-label">Colour</div><div class="colors"><i style="background:#f97316"></i><i style="background:#3b82f6"></i><i class="on" style="background:#a855f7"></i><i style="background:#22c55e"></i><i style="background:#06b6d4"></i><i style="background:#f43f5e"></i></div>
<div class="save">Save habit</div></div>`;

export const HABIT_TRACKER: ExamplePage = {
  key: "canvas-habit-tracker",
  title: "Habit tracker app",
  parent: "health",
  content: boardsInRow(STYLES, [
    { id: "today", title: "Today", ...FRAMES.mobile, html: TODAY },
    { id: "detail", title: "Habit detail", ...FRAMES.mobile, html: DETAIL },
    { id: "new", title: "New habit", ...FRAMES.mobile, html: NEW_HABIT },
  ]),
};
