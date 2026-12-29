import { boardsInRow, SERIF } from "../boards/layout";
import type { ExamplePage } from "../example-types";

const EMAIL_WIDTH = 600;

const STYLES = `
:root{--ink:#1c1917;--muted:#78716c;--line:#e7e5e4;--paper:#fffdf8;--accent:#c2410c;--wash:#f5f0e6}
.mail{min-height:100%;background:var(--wash);padding:28px 0;color:var(--ink)}
.letter{width:540px;margin:0 auto;background:var(--paper);border-radius:6px;overflow:hidden;box-shadow:0 1px 3px rgba(28,25,23,.08)}
.masthead{padding:36px 40px 28px;text-align:center;border-bottom:1px solid var(--line)}
.masthead .issue{font-size:11px;font-weight:700;letter-spacing:.16em;text-transform:uppercase;color:var(--accent)}
.masthead h1{margin-top:10px;font-family:${SERIF};font-size:40px;font-weight:600;letter-spacing:-.01em}
.masthead p{margin-top:6px;font-size:13px;color:var(--muted)}
.block{padding:30px 40px;border-bottom:1px solid var(--line)}
.block h2{font-family:${SERIF};font-size:24px;line-height:1.25;font-weight:600}
.block p{margin-top:10px;font-family:${SERIF};font-size:16.5px;line-height:1.65;color:#44403c}
.label{font-size:11px;font-weight:700;letter-spacing:.14em;text-transform:uppercase;color:var(--muted);margin-bottom:12px}
.cover{height:200px;border-radius:4px;margin-bottom:22px;background:radial-gradient(circle at 30% 35%,#fdba74 0 18%,transparent 19%),linear-gradient(180deg,#fed7aa,#fb923c 60%,#9a3412)}
.read{display:inline-block;margin-top:16px;font-size:14px;font-weight:700;color:var(--accent)}
.list li{display:grid;grid-template-columns:28px 1fr;gap:8px;padding:12px 0;border-top:1px solid var(--line);font-size:15px;line-height:1.5}
.list li:first-child{border-top:0}
.list b{font-family:${SERIF};font-size:20px;color:var(--accent)}
.list small{display:block;color:var(--muted);font-size:13px}
.quote{padding:34px 48px;background:#1c1917;color:#fafaf9;text-align:center}
.quote blockquote{margin:0;font-family:${SERIF};font-size:22px;line-height:1.45;font-style:italic}
.quote cite{display:block;margin-top:12px;font-size:12px;font-style:normal;letter-spacing:.1em;text-transform:uppercase;opacity:.6}
.foot{padding:26px 40px;text-align:center;font-size:12px;line-height:1.7;color:var(--muted)}
.foot u{color:var(--ink)}
.button{display:inline-block;margin-top:20px;padding:13px 26px;border-radius:999px;background:var(--accent);color:#fff;font-weight:700;font-size:14px}`;

const ISSUE = `<div class="mail"><div class="letter">
<div class="masthead"><div class="issue">Issue 12, November 2026</div><h1>Marginalia</h1><p>Notes from a year of reading slowly. Five minutes, every other Sunday.</p></div>
<div class="block"><div class="cover"></div><div class="label">This issue</div><h2>Why I stopped finishing books I don't like</h2>
<p>For years I treated every book as a contract. This spring I gave myself permission to quit at page fifty, and I read more, not less. Here is what changed, and the three books I am glad I abandoned.</p><span class="read">Read the essay &rarr;</span></div>
<div class="block"><div class="label">Worth your time</div><ul class="list">
<li><b>1</b><div>Thinking, Fast and Slow<small>The chapter on the planning fallacy, again. Every project plan should start here.</small></div></li>
<li><b>2</b><div>Choose boring technology<small>A short essay that saves teams a year of regret.</small></div></li>
<li><b>3</b><div>Deep Work, chapter 3<small>On quitting social media without becoming a hermit.</small></div></li>
</ul></div>
<div class="quote"><blockquote>"A book you put down kindly is one you may pick up again."</blockquote><cite>From the notebook</cite></div>
<div class="block"><div class="label">From the notebook</div><p>I now keep one line per book in a single page: the title, the date I stopped, and one sentence I want to remember. Forty lines this year. It is the most useful page I own.</p></div>
<div class="foot">You are reading Marginalia because you signed up at a reading night.<br><u>Unsubscribe</u> &middot; <u>View in browser</u> &middot; <u>Forward to a friend</u></div>
</div></div>`;

const WELCOME = `<div class="mail"><div class="letter">
<div class="masthead"><div class="issue">Welcome</div><h1>Marginalia</h1></div>
<div class="block" style="text-align:center"><h2>Thanks for joining. Here is what to expect.</h2>
<p>Every other Sunday morning: one short essay about reading, three things worth your time, and a line from the notebook. No links to buy anything, ever.</p>
<span class="button">Read the latest issue</span></div>
<div class="block"><div class="label">Start here</div><ul class="list"><li><b>1</b><div>The one-line book log<small>Issue 7, the most forwarded so far</small></div></li><li><b>2</b><div>Reading on a phone without losing the plot<small>Issue 9</small></div></li></ul></div>
<div class="foot">Reply to this email any time. A person reads every reply.</div>
</div></div>`;

export const NEWSLETTER: ExamplePage = {
  key: "canvas-newsletter",
  title: "Newsletter template",
  parent: "articles",
  content: boardsInRow(STYLES, [
    { id: "issue", title: "Issue template", w: EMAIL_WIDTH, h: 1640, html: ISSUE },
    { id: "welcome", title: "Welcome email", w: EMAIL_WIDTH, h: 900, html: WELCOME },
  ]),
};
