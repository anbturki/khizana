import { boardsInRow, FRAMES } from "../boards/layout";
import type { ExamplePage } from "../example-types";

const STYLES = `
:root{--ink:#111827;--muted:#6b7280;--line:#e5e7eb;--brand:#4f46e5;--soft:#eef2ff}
.screen{height:100%;display:flex;flex-direction:column;padding:64px 24px 40px;background:#fff;color:var(--ink)}
.dots{display:flex;gap:6px;justify-content:center}
.dots i{width:6px;height:6px;border-radius:3px;background:var(--line)}
.dots i.on{width:22px;background:var(--brand)}
.art{flex:1;display:flex;align-items:center;justify-content:center}
.blob{width:250px;height:250px;border-radius:44% 56% 52% 48%/48% 42% 58% 52%;background:linear-gradient(140deg,#c7d2fe,#a5f3fc);display:flex;align-items:center;justify-content:center}
.screen h1{font-size:30px;line-height:1.15;letter-spacing:-.02em;font-weight:800}
.screen .lede{margin-top:12px;font-size:16px;line-height:1.55;color:var(--muted)}
.cta{display:flex;align-items:center;justify-content:center;height:54px;margin-top:28px;border-radius:16px;background:var(--brand);color:#fff;font-weight:600;font-size:16px}
.skip{margin-top:14px;text-align:center;font-size:14px;color:var(--muted)}
.head{margin-top:28px}
.choices{display:flex;flex-direction:column;gap:12px;margin-top:28px;flex:1}
.choice{display:flex;align-items:center;gap:14px;padding:16px;border-radius:16px;background:#f9fafb;font-weight:600;font-size:15px}
.choice small{display:block;margin-top:2px;font-weight:400;font-size:13px;color:var(--muted)}
.choice .mark{margin-left:auto;width:22px;height:22px;border-radius:50%;border:2px solid var(--line)}
.choice.on{background:var(--soft);box-shadow:inset 0 0 0 2px var(--brand)}
.choice.on .mark{border:0;background:var(--brand);box-shadow:inset 0 0 0 6px var(--soft)}
.glyph{width:42px;height:42px;border-radius:12px;display:flex;align-items:center;justify-content:center;background:#fff;font-weight:800;color:var(--brand)}
.cal{margin-top:32px;padding:18px;border-radius:20px;background:#f9fafb;flex:1}
.cal-row{display:flex;align-items:center;gap:12px;padding:12px 0;border-top:1px solid var(--line);font-size:14px}
.cal-row:first-child{border-top:0}
.cal-row time{width:48px;color:var(--muted);font-variant-numeric:tabular-nums}
.ev{flex:1;padding:8px 12px;border-radius:10px;font-weight:600}
.ev.a{background:#e0e7ff;color:#3730a3}.ev.b{background:#cffafe;color:#155e75}.ev.c{background:#fef3c7;color:#92400e}
.switch-row{display:flex;align-items:center;justify-content:space-between;padding:16px 0;border-bottom:1px solid var(--line);font-size:15px}
.switch{width:46px;height:28px;border-radius:14px;background:var(--line);position:relative}
.switch::after{content:"";position:absolute;top:3px;left:3px;width:22px;height:22px;border-radius:50%;background:#fff;box-shadow:0 1px 3px rgba(0,0,0,.2)}
.switch.on{background:var(--brand)}
.switch.on::after{left:21px}
.done{flex:1;display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center}
.check{width:96px;height:96px;border-radius:50%;background:var(--soft);display:flex;align-items:center;justify-content:center;margin-bottom:28px}`;

const WELCOME = `<div class="screen"><div class="dots"><i class="on"></i><i></i><i></i><i></i></div>
<div class="art"><div class="blob"><svg width="120" height="120" viewBox="0 0 24 24" fill="none" stroke="#4f46e5" stroke-width="1.4" stroke-linecap="round"><path d="M2 15c2.5 0 2.5-2 5-2s2.5 2 5 2 2.5-2 5-2 2.5 2 5 2"/><path d="M2 19c2.5 0 2.5-2 5-2s2.5 2 5 2 2.5-2 5-2 2.5 2 5 2"/><circle cx="12" cy="7" r="3"/></svg></div></div>
<h1>A calmer week starts here</h1><p class="lede">Tideline gathers your tasks, meetings and goals into one plan you can read in a minute.</p>
<div class="cta">Get started</div><div class="skip">I already have an account</div></div>`;

const GOALS = `<div class="screen"><div class="dots"><i></i><i class="on"></i><i></i><i></i></div>
<div class="head"><h1>What do you want more of?</h1><p class="lede">Pick up to two. You can change this later.</p></div>
<div class="choices">
<div class="choice on"><span class="glyph">F</span><div>Focus time<small>Long blocks without meetings</small></div><span class="mark"></span></div>
<div class="choice"><span class="glyph">C</span><div>Clear priorities<small>Know the top three every day</small></div><span class="mark"></span></div>
<div class="choice on"><span class="glyph">E</span><div>Evenings off<small>Stop work at a set time</small></div><span class="mark"></span></div>
<div class="choice"><span class="glyph">T</span><div>Team visibility<small>See what others are on</small></div><span class="mark"></span></div>
</div><div class="cta">Continue</div></div>`;

const CALENDAR = `<div class="screen"><div class="dots"><i></i><i></i><i class="on"></i><i></i></div>
<div class="head"><h1>Connect your calendar</h1><p class="lede">We read busy times to place focus blocks. We never edit or share your events.</p></div>
<div class="cal">
<div class="cal-row"><time>09:00</time><span class="ev a">Team standup</span></div>
<div class="cal-row"><time>10:00</time><span class="ev b">Focus: pricing page</span></div>
<div class="cal-row"><time>12:30</time><span class="ev c">Lunch with Omar</span></div>
<div class="cal-row"><time>14:00</time><span class="ev b">Focus: release notes</span></div>
</div><div class="cta">Connect Google Calendar</div><div class="skip">Do this later</div></div>`;

const READY = `<div class="screen"><div class="dots"><i></i><i></i><i></i><i class="on"></i></div>
<div class="done"><div class="check"><svg width="44" height="44" viewBox="0 0 24 24" fill="none" stroke="#4f46e5" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M20 6 9 17l-5-5"/></svg></div>
<h1>You're all set</h1><p class="lede">Your first weekly plan is ready. Choose how we keep you posted.</p></div>
<div class="switch-row">Monday morning plan<span class="switch on"></span></div>
<div class="switch-row">Focus block reminders<span class="switch on"></span></div>
<div class="switch-row">Friday digest<span class="switch"></span></div>
<div class="cta">Open my week</div></div>`;

export const ONBOARDING_FLOW: ExamplePage = {
  key: "canvas-onboarding",
  title: "Onboarding flow",
  parent: "projects",
  content: boardsInRow(STYLES, [
    { id: "welcome", title: "1. Welcome", ...FRAMES.mobile, html: WELCOME },
    { id: "goals", title: "2. Goals", ...FRAMES.mobile, html: GOALS },
    { id: "calendar", title: "3. Calendar", ...FRAMES.mobile, html: CALENDAR },
    { id: "ready", title: "4. Ready", ...FRAMES.mobile, html: READY },
  ]),
};
