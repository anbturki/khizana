import { boardsInRow, FRAMES, SERIF } from "../boards/layout";
import type { ExamplePage } from "../example-types";

const STYLES = `
:root{--ink:#18181b;--muted:#71717a;--line:#e4e4e7;--paper:#fafaf7;--accent:#0f766e}
.site{height:100%;display:flex;flex-direction:column;background:var(--paper);color:var(--ink);overflow:hidden}
.top{display:flex;justify-content:space-between;align-items:center;padding:36px 120px;font-size:15px}
.top b{font-family:${SERIF};font-size:22px;font-weight:600}
.top nav{display:flex;gap:32px;color:var(--muted)}
.top nav span.on{color:var(--ink)}
.intro{display:grid;grid-template-columns:1.3fr 1fr;gap:80px;padding:40px 120px 0;align-items:center}
.intro h1{font-family:${SERIF};font-size:64px;line-height:1.05;font-weight:500;letter-spacing:-.02em}
.intro h1 i{color:var(--accent)}
.intro p{margin-top:24px;font-size:19px;line-height:1.6;color:#3f3f46;max-width:560px}
.portrait{height:340px;border-radius:200px 200px 24px 24px;background:radial-gradient(circle at 50% 38%,#fcd9b6 0 17%,transparent 17.5%),radial-gradient(ellipse 34% 30% at 50% 88%,#115e59 0 99%,transparent 100%),linear-gradient(180deg,#ccfbf1,#99f6e4)}
.work{display:grid;grid-template-columns:repeat(3,1fr);gap:28px;padding:64px 120px 0}
.piece .thumb{height:170px;border-radius:16px}
.piece h3{margin-top:16px;font-family:${SERIF};font-size:21px;font-weight:600}
.piece p{margin-top:6px;font-size:14px;line-height:1.5;color:var(--muted)}
.piece .kind{margin-top:10px;font-size:12px;font-weight:700;letter-spacing:.1em;text-transform:uppercase;color:var(--accent)}
.shelf{display:flex;align-items:flex-end;gap:6px;height:150px;padding:0 4px;border-bottom:6px solid #a8a29e}
.spine{border-radius:3px 3px 0 0;display:flex;align-items:flex-end;justify-content:center;padding-bottom:10px;writing-mode:vertical-rl;transform:rotate(180deg);font-size:11px;font-weight:700;letter-spacing:.06em;color:rgba(255,255,255,.9)}
.mobile{height:100%;display:flex;flex-direction:column;background:var(--paper);color:var(--ink);padding:56px 24px 0;overflow:hidden}
.mobile h1{font-family:${SERIF};font-size:38px;line-height:1.1;font-weight:500;margin-top:28px}
.mobile p{margin-top:14px;font-size:16px;line-height:1.6;color:#3f3f46}
.mobile .portrait{height:220px;margin-top:28px}
.list-row{display:flex;justify-content:space-between;padding:16px 0;border-top:1px solid var(--line);font-size:15px}
.list-row span{color:var(--muted);font-size:13px}`;

const SPINES = [
  ["#0f766e", 26, 128, "Deep Work"],
  ["#b45309", 22, 112, "Atomic Habits"],
  ["#1e3a8a", 34, 140, "Thinking"],
  ["#be123c", 24, 120, "Pragmatic"],
  ["#3f3f46", 20, 104, "Walden"],
  ["#7c3aed", 28, 134, "The Overstory"],
  ["#15803d", 22, 116, "Sweetgrass"],
] as const;

const SHELF = `<div class="shelf">${SPINES.map(
  ([colour, width, height, title]) =>
    `<div class="spine" style="background:${colour};width:${width}px;height:${height}px">${title}</div>`,
).join("")}</div>`;

const DESKTOP = `<div class="site"><header class="top"><b>Nadia Rahman</b><nav><span class="on">Home</span><span>Writing</span><span>Bookshelf</span><span>About</span></nav></header>
<section class="intro"><div><h1>I write about <i>reading slowly</i> and building calm software.</h1><p>Product designer in Amman. Twelve years of making tools for people who would rather be doing something else. Every other Sunday I send Marginalia, a short letter about books.</p></div><div class="portrait"></div></section>
<section class="work">
<div class="piece"><div class="thumb" style="background:linear-gradient(135deg,#99f6e4,#0f766e)"></div><div class="kind">Essay</div><h3>The one-line book log</h3><p>Forty books, forty sentences, and why it beats a reading app.</p></div>
<div class="piece"><div class="thumb" style="background:linear-gradient(135deg,#fde68a,#b45309)"></div><div class="kind">Case study</div><h3>Redesigning a planner for calm</h3><p>How we cut the weekly planning meeting from an hour to ten minutes.</p></div>
<div class="piece">${SHELF}<div class="kind">Bookshelf</div><h3>Reading now</h3><p>Seven books on the nightstand, two of them abandoned on purpose.</p></div>
</section></div>`;

const MOBILE = `<div class="mobile"><b style="font-family:${SERIF};font-size:20px">Nadia Rahman</b>
<h1>Reading slowly, building calm software.</h1><p>Product designer in Amman. I send a short letter about books every other Sunday.</p>
<div class="portrait"></div>
<div style="margin-top:28px"><div class="list-row">The one-line book log<span>Essay</span></div><div class="list-row">Redesigning a planner for calm<span>Case study</span></div><div class="list-row">Bookshelf<span>7 books</span></div></div></div>`;

export const PERSONAL_SITE: ExamplePage = {
  key: "canvas-personal-site",
  title: "Personal site",
  content: boardsInRow(STYLES, [
    { id: "desktop", title: "Home, desktop", ...FRAMES.desktop, html: DESKTOP },
    { id: "mobile", title: "Home, mobile", ...FRAMES.mobile, html: MOBILE },
  ]),
};
