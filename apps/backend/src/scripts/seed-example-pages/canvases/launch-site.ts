import { boardsInRow, FRAMES } from "../boards/layout";
import type { ExamplePage } from "../example-types";

const STYLES = `
:root{--ink:#0b1220;--muted:#5b6475;--line:#e6e8ef;--brand:#4f46e5;--brand-2:#06b6d4;--soft:#f6f7fb}
.page{height:100%;display:flex;flex-direction:column;background:#fff;color:var(--ink);overflow:hidden}
.nav{display:flex;align-items:center;justify-content:space-between;padding:28px 96px}
.logo{display:flex;align-items:center;gap:10px;font-weight:800;font-size:20px;letter-spacing:-.02em}
.logo i{width:28px;height:28px;border-radius:8px;background:linear-gradient(135deg,var(--brand),var(--brand-2))}
.links{display:flex;gap:36px;font-size:15px;color:var(--muted)}
.btn{display:inline-flex;align-items:center;justify-content:center;height:46px;padding:0 24px;border-radius:12px;font-weight:600;font-size:15px}
.btn.primary{background:var(--ink);color:#fff}
.btn.brand{background:var(--brand);color:#fff;box-shadow:0 8px 24px rgba(79,70,229,.3)}
.btn.ghost{border:1px solid var(--line);background:#fff}
.eyebrow{display:inline-flex;align-items:center;gap:8px;padding:6px 14px;border-radius:999px;background:#eef2ff;color:var(--brand);font-size:13px;font-weight:600}
.section{flex:1;display:flex;flex-direction:column;align-items:center;padding:56px 96px 0;text-align:center}
.section h2{font-size:48px;line-height:1.1;letter-spacing:-.03em;font-weight:800;margin-top:18px}
.section .lede{margin-top:16px;font-size:19px;line-height:1.55;color:var(--muted);max-width:640px}
.hero{position:relative;flex:1;display:flex;flex-direction:column;align-items:center;text-align:center;padding:48px 96px 0}
.hero::before{content:"";position:absolute;inset:-200px 0 auto;height:700px;background:radial-gradient(600px 300px at 30% 40%,rgba(79,70,229,.18),transparent),radial-gradient(500px 280px at 70% 30%,rgba(6,182,212,.16),transparent)}
.hero>*{position:relative}
.hero h1{margin-top:22px;font-size:72px;line-height:1.02;letter-spacing:-.04em;font-weight:850;max-width:900px}
.hero h1 em{font-style:normal;background:linear-gradient(90deg,var(--brand),var(--brand-2));-webkit-background-clip:text;background-clip:text;color:transparent}
.hero p{margin-top:22px;font-size:20px;line-height:1.55;color:var(--muted);max-width:620px}
.actions{display:flex;gap:12px;margin-top:32px}
.proof{margin-top:18px;font-size:13px;color:var(--muted)}
.window{margin-top:48px;width:1040px;height:340px;border-radius:18px 18px 0 0;background:#fff;border:1px solid var(--line);border-bottom:0;box-shadow:0 30px 80px rgba(11,18,32,.14);overflow:hidden;text-align:left}
.bar{display:flex;gap:7px;padding:14px 18px;border-bottom:1px solid var(--line)}
.bar i{width:11px;height:11px;border-radius:50%;background:#e3e5ec}
.cols{display:grid;grid-template-columns:repeat(4,1fr);gap:16px;padding:20px}
.col h5{margin:0 0 10px;font-size:12px;letter-spacing:.06em;text-transform:uppercase;color:var(--muted)}
.card{padding:12px 14px;margin-bottom:10px;border-radius:10px;background:var(--soft);font-size:13px;font-weight:500}
.card small{display:block;margin-top:6px;color:var(--muted);font-weight:400}
.tag{display:inline-block;margin-top:8px;padding:2px 8px;border-radius:6px;font-size:11px;font-weight:600}
.t-blue{background:#e0e7ff;color:#4338ca}.t-cyan{background:#cffafe;color:#0e7490}.t-amber{background:#fef3c7;color:#b45309}.t-green{background:#dcfce7;color:#15803d}
.grid3{display:grid;grid-template-columns:repeat(3,1fr);gap:24px;margin-top:56px;width:100%;text-align:left}
.feature{padding:32px;border-radius:20px;background:var(--soft)}
.feature .icon{width:48px;height:48px;border-radius:14px;display:flex;align-items:center;justify-content:center;background:#fff;box-shadow:0 4px 12px rgba(11,18,32,.08)}
.feature h3{margin-top:22px;font-size:21px;letter-spacing:-.01em}
.feature p{margin-top:10px;font-size:15px;line-height:1.6;color:var(--muted)}
.plans{display:grid;grid-template-columns:repeat(3,1fr);gap:24px;margin-top:48px;width:100%;text-align:left;align-items:start}
.plan{padding:32px;border-radius:22px;border:1px solid var(--line);background:#fff}
.plan.featured{background:var(--ink);color:#fff;border-color:var(--ink);transform:translateY(-12px);box-shadow:0 30px 60px rgba(11,18,32,.25)}
.plan h4{margin:0;font-size:16px}
.plan .price{margin-top:18px;font-size:52px;font-weight:800;letter-spacing:-.03em}
.plan .price span{font-size:16px;font-weight:500;opacity:.6}
.plan .blurb{margin-top:6px;font-size:14px;opacity:.7}
.plan ul{margin-top:24px;display:flex;flex-direction:column;gap:12px;font-size:15px}
.plan li::before{content:"";display:inline-block;width:8px;height:8px;margin-right:12px;border-radius:50%;background:var(--brand-2)}
.plan .btn{width:100%;margin-top:28px}
.toggle{display:inline-flex;margin-top:28px;padding:4px;border-radius:12px;background:var(--soft);font-size:14px;font-weight:600}
.toggle span{padding:8px 18px;border-radius:9px;color:var(--muted)}
.toggle span.on{background:#fff;color:var(--ink);box-shadow:0 1px 3px rgba(11,18,32,.1)}
.split{flex:1;display:grid;grid-template-columns:1fr 1fr}
.split .left{display:flex;flex-direction:column;justify-content:center;padding:0 96px;background:linear-gradient(160deg,#1e1b4b,#0b1220 60%);color:#fff}
.split .left h2{font-size:44px;line-height:1.1;letter-spacing:-.03em}
.split .left blockquote{margin:40px 0 0;font-size:19px;line-height:1.6;opacity:.85}
.split .left cite{display:block;margin-top:14px;font-style:normal;font-size:14px;opacity:.6}
.split .right{display:flex;align-items:center;justify-content:center}
.form{width:420px}
.form h3{font-size:28px;letter-spacing:-.02em}
.form p{margin-top:8px;color:var(--muted)}
.field{margin-top:22px}
.field label{display:block;font-size:13px;font-weight:600;margin-bottom:8px}
.field div{height:48px;display:flex;align-items:center;padding:0 16px;border:1px solid var(--line);border-radius:12px;color:#9aa1b1;font-size:15px}
.field div.focus{border-color:var(--brand);color:var(--ink)}
.form .btn{width:100%;margin-top:26px}
.or{display:flex;align-items:center;gap:12px;margin:22px 0;color:#9aa1b1;font-size:13px}
.or::before,.or::after{content:"";flex:1;height:1px;background:var(--line)}
.fine{margin-top:18px;font-size:12px;color:#9aa1b1;text-align:center}`;

const NAV = `<nav class="nav"><div class="logo"><i></i>Tideline</div><div class="links"><span>Product</span><span>Pricing</span><span>Customers</span><span>Changelog</span></div><div class="actions" style="margin:0"><span class="btn ghost">Sign in</span><span class="btn primary">Start free</span></div></nav>`;

const HERO = `<div class="page">${NAV}<section class="hero">
<span class="eyebrow">New: weekly plans that write themselves</span>
<h1>Plan the week your team <em>actually</em> has</h1>
<p>Tideline turns scattered tasks, meetings and goals into one calm weekly plan, so everyone knows what matters by Monday at nine.</p>
<div class="actions"><span class="btn brand">Start free for 14 days</span><span class="btn ghost">Watch a 2 minute tour</span></div>
<div class="proof">No card needed. Used by 4,200 teams.</div>
<div class="window"><div class="bar"><i></i><i></i><i></i></div><div class="cols">
<div class="col"><h5>Monday</h5><div class="card">Kickoff: Q4 roadmap<small>10:00, 45 min</small><span class="tag t-blue">Meeting</span></div><div class="card">Draft pricing page<small>Deep work</small><span class="tag t-cyan">Focus</span></div></div>
<div class="col"><h5>Tuesday</h5><div class="card">Review onboarding copy<small>Lina, Omar</small><span class="tag t-amber">Review</span></div><div class="card">Ship search filters<small>Due today</small><span class="tag t-green">Release</span></div></div>
<div class="col"><h5>Wednesday</h5><div class="card">Customer calls x3<small>13:00 to 15:00</small><span class="tag t-blue">Meeting</span></div><div class="card">No-meeting afternoon<small>Protected</small><span class="tag t-cyan">Focus</span></div></div>
<div class="col"><h5>Thursday</h5><div class="card">Design crit<small>Figma file attached</small><span class="tag t-amber">Review</span></div><div class="card">Write release notes<small>30 min</small><span class="tag t-green">Release</span></div></div>
</div></div></section></div>`;

const FEATURE_ICON = (colour: string, shape: string) =>
  `<span class="icon"><svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="${colour}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${shape}</svg></span>`;

const FEATURES = `<div class="page">${NAV}<section class="section">
<span class="eyebrow">Why teams switch</span>
<h2>Less status, more progress</h2>
<p class="lede">Everything a planning tool should do, and nothing that turns planning into a second job.</p>
<div class="grid3">
<div class="feature">${FEATURE_ICON("#4f46e5", '<rect x="3" y="4" width="18" height="17" rx="2"/><path d="M3 9h18M8 2v4M16 2v4"/>')}<h3>One weekly view</h3><p>Tasks, meetings and goals on one board, grouped by day. Drag anything to replan in seconds.</p></div>
<div class="feature">${FEATURE_ICON("#06b6d4", '<path d="M12 3v3M12 18v3M3 12h3M18 12h3"/><circle cx="12" cy="12" r="5"/>')}<h3>Focus time, protected</h3><p>Tideline holds deep work blocks on everyone's calendar and moves them when a meeting lands.</p></div>
<div class="feature">${FEATURE_ICON("#f59e0b", '<path d="M4 19V9M10 19V5M16 19v-7M22 19H2"/>')}<h3>Progress without meetings</h3><p>A Friday digest shows what shipped, what slipped and why, written from the work itself.</p></div>
<div class="feature">${FEATURE_ICON("#10b981", '<path d="M20 6 9 17l-5-5"/>')}<h3>Goals that stay visible</h3><p>Every task links to a quarterly goal, so the weekly plan never drifts from the big picture.</p></div>
<div class="feature">${FEATURE_ICON("#f43f5e", '<circle cx="9" cy="8" r="3"/><circle cx="17" cy="10" r="2.5"/><path d="M3 20c0-3 3-5 6-5s6 2 6 5M15 20c0-2 1.5-3.5 4-3.5"/>')}<h3>Built for small teams</h3><p>Two to fifty people. No admin console to learn, no consultants, set up in an afternoon.</p></div>
<div class="feature">${FEATURE_ICON("#8b5cf6", '<rect x="4" y="11" width="16" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>')}<h3>Private by default</h3><p>Your plans are yours. Encrypted at rest, exportable any time, never used to train anything.</p></div>
</div></section></div>`;

const PRICING = `<div class="page">${NAV}<section class="section">
<h2>Simple pricing, no seat traps</h2>
<p class="lede">Pay for the people who plan. Viewers are always free.</p>
<div class="toggle"><span>Monthly</span><span class="on">Yearly, save 20%</span></div>
<div class="plans">
<div class="plan"><h4>Starter</h4><div class="price">$0<span> / person</span></div><div class="blurb">For trying it with a few friends.</div><ul><li>Up to 5 people</li><li>Weekly board</li><li>Calendar sync</li></ul><span class="btn ghost">Start free</span></div>
<div class="plan featured"><h4>Team</h4><div class="price">$8<span> / person / month</span></div><div class="blurb">Everything most teams need.</div><ul><li>Unlimited people</li><li>Focus time protection</li><li>Friday digest</li><li>Goals and quarterly view</li></ul><span class="btn brand">Start 14 day trial</span></div>
<div class="plan"><h4>Company</h4><div class="price">$14<span> / person / month</span></div><div class="blurb">For many teams under one roof.</div><ul><li>Single sign-on</li><li>Audit log and exports</li><li>Priority support</li></ul><span class="btn ghost">Talk to us</span></div>
</div></section></div>`;

const SIGNUP = `<div class="page"><div class="split">
<div class="left"><div class="logo"><i></i>Tideline</div><h2 style="margin-top:56px">Your first plan is five minutes away.</h2>
<blockquote>"We cut our Monday planning meeting from an hour to ten minutes. Nobody misses the old way."</blockquote><cite>Hana Okafor, Head of Product at Lumen</cite></div>
<div class="right"><div class="form"><h3>Create your account</h3><p>Free for 14 days. No card.</p>
<span class="btn ghost" style="width:100%;margin-top:26px">Continue with Google</span>
<div class="or">or with email</div>
<div class="field" style="margin-top:0"><label>Work email</label><div class="focus">hana@lumen.studio</div></div>
<div class="field"><label>Team name</label><div>Lumen product team</div></div>
<span class="btn brand">Send me a sign-in code</span>
<div class="fine">By continuing you agree to the terms and the privacy policy.</div></div></div>
</div></div>`;

const { w, h } = FRAMES.desktop;

export const LAUNCH_SITE: ExamplePage = {
  key: "canvas-launch-site",
  title: "Launch site",
  parent: "projects",
  content: boardsInRow(STYLES, [
    { id: "hero", title: "Hero", w, h, html: HERO },
    { id: "features", title: "Features", w, h, html: FEATURES },
    { id: "pricing", title: "Pricing", w, h, html: PRICING },
    { id: "signup", title: "Sign up", w, h, html: SIGNUP },
  ]),
};
