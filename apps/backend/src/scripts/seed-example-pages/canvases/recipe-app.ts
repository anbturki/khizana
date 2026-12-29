import { boardsInRow, FRAMES, SERIF } from "../boards/layout";
import type { ExamplePage } from "../example-types";

const STYLES = `
:root{--ink:#2b2118;--muted:#8a7f74;--bg:#fffaf3;--line:#efe6da;--tomato:#e8553e;--olive:#6b7f3a;--saffron:#f2a541}
.screen{height:100%;display:flex;flex-direction:column;background:var(--bg);color:var(--ink);overflow:hidden}
.pad{padding:0 20px}
.greet{padding-top:60px;font-size:14px;color:var(--muted)}
.screen h1{margin-top:4px;font-family:${SERIF};font-size:30px;font-weight:600;line-height:1.15}
.search{margin-top:18px;height:48px;display:flex;align-items:center;padding:0 16px;border-radius:14px;background:#fff;border:1px solid var(--line);color:var(--muted);font-size:15px}
.cats{display:flex;gap:8px;margin-top:16px}
.cat{padding:8px 14px;border-radius:999px;background:#fff;font-size:13.5px;font-weight:600;color:var(--muted)}
.cat.on{background:var(--tomato);color:#fff}
.section-title{display:flex;justify-content:space-between;margin-top:24px;font-weight:700;font-size:17px}
.section-title span{font-size:13px;font-weight:600;color:var(--tomato)}
.feature{margin-top:12px;height:200px;border-radius:24px;position:relative;overflow:hidden}
.feature .info{position:absolute;left:0;right:0;bottom:0;padding:18px;background:linear-gradient(transparent,rgba(43,33,24,.75));color:#fff}
.feature .info b{font-family:${SERIF};font-size:22px}
.feature .info small{display:block;margin-top:4px;opacity:.85}
.minis{display:grid;grid-template-columns:1fr 1fr;gap:12px;margin-top:12px}
.mini .img{height:110px;border-radius:18px}
.mini b{display:block;margin-top:8px;font-size:14px}
.mini small{color:var(--muted);font-size:12px}
.plate-shakshuka{background:radial-gradient(circle at 38% 42%,#fff7e0 0 7%,#f5c542 7.5% 11%,transparent 11.5%),radial-gradient(circle at 62% 58%,#fff7e0 0 7%,#f5c542 7.5% 11%,transparent 11.5%),radial-gradient(circle at 60% 34%,#6b7f3a 0 2%,transparent 2.5%),radial-gradient(circle at 50% 50%,#d9432b 0 38%,#3a2a20 38.5% 44%,#e9dccb 44.5%)}
.plate-soup{background:radial-gradient(circle at 46% 44%,#fff 0 4%,transparent 4.5%),radial-gradient(circle at 50% 50%,#f08a3c 0 36%,#fdf3e6 36.5% 46%,#e9c99d 46.5%)}
.plate-salad{background:radial-gradient(circle at 40% 40%,#6b7f3a 0 9%,transparent 9.5%),radial-gradient(circle at 60% 55%,#e8553e 0 7%,transparent 7.5%),radial-gradient(circle at 45% 62%,#f2a541 0 6%,transparent 6.5%),radial-gradient(circle at 50% 50%,#a3c46c 0 38%,#fdf3e6 38.5% 46%,#d4e2b8 46.5%)}
.hero-img{height:330px}
.sheet{flex:1;margin-top:-28px;border-radius:28px 28px 0 0;background:var(--bg);padding:24px 20px 0;position:relative}
.facts{display:flex;gap:10px;margin-top:14px}
.fact{flex:1;padding:12px;border-radius:14px;background:#fff;text-align:center;font-size:12px;color:var(--muted)}
.fact b{display:block;font-size:16px;color:var(--ink)}
.ing{margin-top:18px}
.ing-row{display:flex;justify-content:space-between;padding:11px 0;border-bottom:1px solid var(--line);font-size:15px}
.ing-row span{color:var(--muted)}
.cta{position:absolute;left:20px;right:20px;bottom:30px;height:56px;border-radius:18px;background:var(--ink);color:#fff;display:flex;align-items:center;justify-content:center;font-weight:700}
.cook{height:100%;display:flex;flex-direction:column;padding:60px 24px 36px;background:#2b2118;color:#fff6ea}
.progress{display:flex;gap:6px}
.progress i{flex:1;height:4px;border-radius:2px;background:rgba(255,246,234,.2)}
.progress i.on{background:var(--saffron)}
.step-n{margin-top:40px;font-size:13px;font-weight:700;letter-spacing:.14em;text-transform:uppercase;color:var(--saffron)}
.cook h2{margin-top:14px;font-family:${SERIF};font-size:32px;line-height:1.25;font-weight:500}
.timer{margin:auto 0;align-self:center;width:210px;height:210px;border-radius:50%;background:conic-gradient(var(--saffron) 0 62%,rgba(255,246,234,.12) 0);display:flex;align-items:center;justify-content:center}
.timer span{width:184px;height:184px;border-radius:50%;background:#2b2118;display:flex;flex-direction:column;align-items:center;justify-content:center;font-size:44px;font-weight:700;font-variant-numeric:tabular-nums}
.timer small{font-size:13px;font-weight:500;opacity:.6;margin-top:4px}
.nav-row{display:flex;gap:12px}
.nav-row span{flex:1;height:54px;border-radius:16px;display:flex;align-items:center;justify-content:center;font-weight:700;background:rgba(255,246,234,.1)}
.nav-row span.next{background:var(--saffron);color:#2b2118}`;

const BROWSE = `<div class="screen"><div class="pad"><div class="greet">Good evening, Sam</div><h1>What are we cooking tonight?</h1>
<div class="search">Search 214 saved recipes</div>
<div class="cats"><span class="cat on">All</span><span class="cat">Quick</span><span class="cat">Vegetarian</span><span class="cat">Soups</span></div>
<div class="section-title">Tonight's pick<span>Shuffle</span></div>
<div class="feature plate-shakshuka"><div class="info"><b>Shakshuka</b><small>25 min &middot; serves 2 &middot; vegetarian</small></div></div>
<div class="section-title">Cooked recently<span>See all</span></div>
<div class="minis"><div class="mini"><div class="img plate-soup"></div><b>Red lentil soup</b><small>35 min</small></div><div class="mini"><div class="img plate-salad"></div><b>Fattoush</b><small>15 min</small></div></div></div></div>`;

const RECIPE = `<div class="screen"><div class="hero-img plate-shakshuka"></div><div class="sheet"><h1>Shakshuka</h1>
<div class="facts"><div class="fact"><b>25 min</b>total</div><div class="fact"><b>2</b>servings</div><div class="fact"><b>Easy</b>level</div></div>
<div class="ing"><div class="ing-row">Eggs<span>4</span></div><div class="ing-row">Crushed tomatoes<span>400 g</span></div><div class="ing-row">Red pepper<span>1</span></div><div class="ing-row">Onion<span>1</span></div><div class="ing-row">Cumin and paprika<span>1 tsp each</span></div></div>
<div class="cta">Start cooking</div></div></div>`;

const COOK = `<div class="cook"><div class="progress"><i class="on"></i><i class="on"></i><i class="on"></i><i></i><i></i></div>
<div class="step-n">Step 3 of 5</div><h2>Make four wells in the sauce, crack in the eggs, cover and cook on low.</h2>
<div class="timer"><span>4:12<small>of 7:00</small></span></div>
<div class="nav-row"><span>Back</span><span class="next">Next step</span></div></div>`;

export const RECIPE_APP: ExamplePage = {
  key: "canvas-recipe-app",
  title: "Recipe app",
  parent: "recipes",
  content: boardsInRow(STYLES, [
    { id: "browse", title: "Browse", ...FRAMES.mobile, html: BROWSE },
    { id: "recipe", title: "Recipe", ...FRAMES.mobile, html: RECIPE },
    { id: "cook", title: "Cook mode", ...FRAMES.mobile, html: COOK },
  ]),
};
