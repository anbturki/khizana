import { boardsInRow, FRAMES, SERIF } from "../boards/layout";
import type { ExamplePage } from "../example-types";

const STYLES = `
:root{--ink:#2a2420;--muted:#7c6f64;--paper:#f6efe3;--accent:#9c3d2a;--gold:#b08a4a}
.poster{height:100%;display:flex;flex-direction:column;padding:64px 72px;background:var(--paper);background-image:radial-gradient(rgba(42,36,32,.05) 1px,transparent 1px);background-size:6px 6px;color:var(--ink);font-family:${SERIF}}
.frame{flex:1;display:flex;flex-direction:column;padding:44px 52px;border:1.5px solid var(--gold);outline:1px solid var(--gold);outline-offset:6px}
.crest{text-align:center}
.crest .small{font-family:-apple-system,"Segoe UI",sans-serif;font-size:11px;font-weight:700;letter-spacing:.32em;text-transform:uppercase;color:var(--gold)}
.crest h1{margin-top:12px;font-size:64px;font-weight:500;letter-spacing:.02em;line-height:1}
.crest p{margin-top:10px;font-style:italic;color:var(--muted);font-size:17px}
.rule{display:flex;align-items:center;gap:14px;margin:28px 0 8px;color:var(--gold)}
.rule::before,.rule::after{content:"";flex:1;height:1px;background:var(--gold)}
.rule span{font-size:13px;letter-spacing:.3em;text-transform:uppercase;font-family:-apple-system,"Segoe UI",sans-serif;font-weight:700}
.dish{display:grid;grid-template-columns:1fr auto;gap:2px 16px;padding:12px 0}
.dish b{font-size:20px;font-weight:600}
.dish .price{font-size:19px;color:var(--accent);font-variant-numeric:oldstyle-nums}
.dish small{grid-column:1 / -1;font-style:italic;color:var(--muted);font-size:15px}
.cols{display:grid;grid-template-columns:1fr 1fr;gap:0 48px}
.foot{margin-top:auto;text-align:center;font-size:14px;font-style:italic;color:var(--muted)}`;

function dish(name: string, price: number, note: string): string {
  return `<div class="dish"><b>${name}</b><span class="price">${price}</span><small>${note}</small></div>`;
}

const POSTER = `<div class="poster"><div class="frame">
<div class="crest"><div class="small">Est. 2019 &middot; Jabal Amman</div><h1>Olive &amp; Ember</h1><p>A wood-fired kitchen. Autumn menu.</p></div>
<div class="rule"><span>To start</span></div>
<div class="cols">${dish("Charred eggplant", 6, "tahini, pomegranate, toasted pine nuts")}${dish("Warm flatbread", 4, "za'atar, olive oil from Ajloun")}${dish("Burrata", 9, "roasted grapes, sumac, basil")}${dish("Lentil soup", 5, "cumin, lemon, crispy onions")}</div>
<div class="rule"><span>From the fire</span></div>
<div class="cols">${dish("Lamb shoulder", 22, "slow cooked eight hours, freekeh, yogurt")}${dish("Whole sea bream", 19, "chermoula, charred lemon")}${dish("Chicken musakhan", 16, "sumac onions, taboon bread")}${dish("Cauliflower steak", 13, "green tahini, almonds, chili")}</div>
<div class="rule"><span>Something sweet</span></div>
<div class="cols">${dish("Knafeh", 7, "baked to order, orange blossom syrup")}${dish("Date cake", 6, "salted caramel, cardamom cream")}</div>
<div class="foot">Ask us about the day's catch. Prices in JOD, service included.</div>
</div></div>`;

export const MENU_POSTER: ExamplePage = {
  key: "canvas-menu-poster",
  title: "Restaurant menu poster",
  parent: "recipes",
  content: boardsInRow(STYLES, [
    { id: "menu", title: "Autumn menu", ...FRAMES.poster, html: POSTER },
  ]),
};
