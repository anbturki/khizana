import { boardsInRow, MONO } from "../boards/layout";
import type { ExamplePage } from "../example-types";

const W = 1200;
const H = 800;

const STYLES = `
:root{--ink:#0b1220;--muted:#5b6475;--line:#e6e8ef;--soft:#f6f7fb;--brand:#4f46e5;--brand-2:#06b6d4}
.sheet{height:100%;display:flex;flex-direction:column;padding:64px 72px;background:#fff;color:var(--ink)}
.kicker{font-size:12px;font-weight:700;letter-spacing:.14em;text-transform:uppercase;color:var(--brand)}
.sheet h1{margin-top:12px;font-size:44px;letter-spacing:-.03em}
.sheet .lede{margin-top:10px;font-size:17px;line-height:1.55;color:var(--muted);max-width:720px}
.body{flex:1;margin-top:44px;min-height:0}
.cover{height:100%;display:flex;flex-direction:column;justify-content:space-between;padding:72px;background:linear-gradient(135deg,#1e1b4b,#4f46e5 55%,#06b6d4);color:#fff}
.cover h1{font-size:96px;letter-spacing:-.05em;line-height:.95}
.cover p{font-size:20px;opacity:.85;max-width:560px;line-height:1.5}
.cover .meta{display:flex;gap:48px;font-size:14px;opacity:.75}
.mark{display:flex;align-items:center;gap:18px;font-size:44px;font-weight:800;letter-spacing:-.03em}
.mark i{width:64px;height:64px;border-radius:18px;background:linear-gradient(135deg,var(--brand),var(--brand-2))}
.logos{display:grid;grid-template-columns:repeat(3,1fr);gap:20px;height:100%}
.tile{border-radius:20px;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:16px;font-size:13px;color:var(--muted)}
.tile.light{background:var(--soft)}.tile.dark{background:var(--ink);color:#9aa1b1}.tile.brand{background:var(--brand);color:#c7d2fe}
.tile.dark .mark,.tile.brand .mark{color:#fff}
.tile.brand .mark i{background:#fff}
.swatches{display:grid;grid-template-columns:repeat(4,1fr);gap:20px}
.swatch{border-radius:18px;overflow:hidden;background:var(--soft)}
.swatch .chip{height:150px}
.swatch .info{padding:14px 16px;font-size:14px;font-weight:600}
.swatch code{display:block;margin-top:4px;font-family:${MONO};font-size:12px;font-weight:400;color:var(--muted)}
.ramp{display:flex;margin-top:28px;border-radius:14px;overflow:hidden;height:56px}
.ramp span{flex:1}
.type-row{display:grid;grid-template-columns:160px 1fr;align-items:baseline;gap:24px;padding:16px 0;border-top:1px solid var(--line)}
.type-row code{font-family:${MONO};font-size:12px;color:var(--muted)}
.space-row{display:flex;align-items:center;gap:20px;padding:4px 0;font-size:13px}
.space-row code{width:80px;font-family:${MONO};color:var(--muted)}
.space-row b{height:20px;border-radius:4px;background:#c7d2fe}
.radii{display:flex;gap:24px;margin-top:24px}
.radii div{width:90px;height:90px;background:var(--soft);border:2px solid #c7d2fe;display:flex;align-items:flex-end;justify-content:center;padding-bottom:10px;font-family:${MONO};font-size:12px;color:var(--muted)}
.btn-grid{display:grid;grid-template-columns:140px repeat(4,1fr);gap:20px 24px;align-items:center}
.btn-grid .h{font-size:12px;font-weight:700;letter-spacing:.08em;text-transform:uppercase;color:var(--muted)}
.btn{display:inline-flex;align-items:center;justify-content:center;height:44px;padding:0 20px;border-radius:12px;font-weight:600;font-size:15px}
.btn.primary{background:var(--brand);color:#fff}
.btn.secondary{background:var(--soft);color:var(--ink)}
.btn.outline{border:1px solid var(--line);color:var(--ink)}
.btn.danger{background:#fee2e2;color:#b91c1c}
.btn.hover{filter:brightness(.92)}
.btn.disabled{opacity:.4}
.fields{display:grid;grid-template-columns:repeat(2,1fr);gap:28px 40px}
.field label{display:block;font-size:13px;font-weight:600;margin-bottom:8px}
.input{height:48px;display:flex;align-items:center;padding:0 16px;border:1px solid var(--line);border-radius:12px;font-size:15px;color:#9aa1b1}
.input.focus{border-color:var(--brand);color:var(--ink)}
.input.error{border-color:#ef4444;color:var(--ink)}
.help{margin-top:6px;font-size:12.5px;color:var(--muted)}
.help.error{color:#dc2626}
.cards{display:grid;grid-template-columns:repeat(3,1fr);gap:24px}
.card{padding:24px;border-radius:18px;background:var(--soft)}
.card h3{font-size:18px;margin-top:14px}
.card p{margin-top:8px;font-size:14px;line-height:1.55;color:var(--muted)}
.badges{display:flex;flex-wrap:wrap;gap:10px;margin-top:36px}
.badge{padding:5px 12px;border-radius:999px;font-size:13px;font-weight:600}
.b1{background:#e0e7ff;color:#4338ca}.b2{background:#cffafe;color:#0e7490}.b3{background:#dcfce7;color:#15803d}.b4{background:#fef3c7;color:#b45309}.b5{background:#fee2e2;color:#b91c1c}.b6{background:#f1f5f9;color:#475569}`;

function sheet(kicker: string, title: string, lede: string, body: string): string {
  return `<div class="sheet"><span class="kicker">${kicker}</span><h1>${title}</h1><p class="lede">${lede}</p><div class="body">${body}</div></div>`;
}

const COVER = `<div class="cover"><div class="mark" style="color:#fff"><i style="background:#fff"></i>Tideline</div>
<div><h1>Brand and<br>interface guide</h1><p style="margin-top:24px">How Tideline looks, sounds and behaves. Use it when you design a screen, write a release note or make a slide.</p></div>
<div class="meta"><span>Version 2.1</span><span>Owner: Design team</span><span>Updated November 2026</span></div></div>`;

const LOGO = sheet(
  "01 Logo",
  "The mark",
  "A rounded square for the tide and a wordmark set tight. Keep clear space equal to the height of the square on every side.",
  `<div class="logos"><div class="tile light"><div class="mark"><i></i>Tideline</div>On light</div><div class="tile dark"><div class="mark"><i></i>Tideline</div>On dark</div><div class="tile brand"><div class="mark"><i></i>Tideline</div>On brand</div></div>`,
);

const SWATCHES = [
  ["Indigo 600", "#4F46E5", "Primary actions, links"],
  ["Cyan 500", "#06B6D4", "Highlights, focus"],
  ["Ink 950", "#0B1220", "Text, dark surfaces"],
  ["Mist 50", "#F6F7FB", "Page tone, cards"],
] as const;

const COLOURS = sheet(
  "02 Colour",
  "Colour",
  "Indigo carries action, cyan carries attention. Everything else is ink on mist, so the two accents always mean something.",
  `<div class="swatches">${SWATCHES.map(
    ([name, hex, use]) =>
      `<div class="swatch"><div class="chip" style="background:${hex}"></div><div class="info">${name}<code>${hex}</code><code>${use}</code></div></div>`,
  ).join(
    "",
  )}</div><div class="ramp"><span style="background:#eef2ff"></span><span style="background:#e0e7ff"></span><span style="background:#c7d2fe"></span><span style="background:#a5b4fc"></span><span style="background:#818cf8"></span><span style="background:#6366f1"></span><span style="background:#4f46e5"></span><span style="background:#4338ca"></span><span style="background:#3730a3"></span><span style="background:#312e81"></span></div>`,
);

const TYPE_SCALE = [
  [
    "Display",
    "56 / 60, 800",
    "font-size:56px;font-weight:800;letter-spacing:-.04em",
    "Plan the week",
  ],
  [
    "Heading 1",
    "40 / 48, 800",
    "font-size:40px;font-weight:800;letter-spacing:-.03em",
    "Your weekly plan",
  ],
  [
    "Heading 2",
    "28 / 36, 700",
    "font-size:28px;font-weight:700;letter-spacing:-.02em",
    "Focus time this week",
  ],
  [
    "Body",
    "16 / 26, 400",
    "font-size:16px;line-height:1.6",
    "Tideline keeps deep work on the calendar and moves it when a meeting lands.",
  ],
  [
    "Caption",
    "13 / 18, 500",
    "font-size:13px;font-weight:500;color:#5b6475",
    "Updated 4 minutes ago",
  ],
] as const;

const TYPOGRAPHY = sheet(
  "03 Type",
  "Typography",
  "One family, the system sans, in five sizes. Headings tighten their tracking as they grow.",
  TYPE_SCALE.map(
    ([name, spec, style, sample]) =>
      `<div class="type-row"><div><b>${name}</b><br><code>${spec}</code></div><div style="${style}">${sample}</div></div>`,
  ).join(""),
);

const SPACE_STEPS = [4, 8, 12, 16, 24, 32, 48, 64] as const;

const SPACING = sheet(
  "04 Space",
  "Spacing and radius",
  "A 4 point grid. Radius grows with the size of the surface: controls 12, cards 18, sheets 24.",
  `${SPACE_STEPS.map((step) => `<div class="space-row"><code>space-${step}</code><b style="width:${step * 6}px"></b>${step}px</div>`).join("")}
<div class="radii"><div style="border-radius:6px">6</div><div style="border-radius:12px">12</div><div style="border-radius:18px">18</div><div style="border-radius:24px">24</div><div style="border-radius:55px">full</div></div>`,
);

const BUTTONS = sheet(
  "05 Components",
  "Buttons",
  "One primary button per view. Secondary and outline for everything else; danger only for actions that delete.",
  `<div class="btn-grid"><span></span><span class="h">Default</span><span class="h">Hover</span><span class="h">Disabled</span><span class="h">Small</span>
<span class="h">Primary</span><span><span class="btn primary">Save plan</span></span><span><span class="btn primary hover">Save plan</span></span><span><span class="btn primary disabled">Save plan</span></span><span><span class="btn primary" style="height:34px;padding:0 14px;font-size:13px">Save</span></span>
<span class="h">Secondary</span><span><span class="btn secondary">Add task</span></span><span><span class="btn secondary hover">Add task</span></span><span><span class="btn secondary disabled">Add task</span></span><span><span class="btn secondary" style="height:34px;padding:0 14px;font-size:13px">Add</span></span>
<span class="h">Outline</span><span><span class="btn outline">Share</span></span><span><span class="btn outline hover">Share</span></span><span><span class="btn outline disabled">Share</span></span><span><span class="btn outline" style="height:34px;padding:0 14px;font-size:13px">Share</span></span>
<span class="h">Danger</span><span><span class="btn danger">Delete week</span></span><span><span class="btn danger hover">Delete week</span></span><span><span class="btn danger disabled">Delete week</span></span><span><span class="btn danger" style="height:34px;padding:0 14px;font-size:13px">Delete</span></span></div>`,
);

const FIELDS = sheet(
  "06 Components",
  "Form fields",
  "Fields keep their border in every state. Focus changes the border colour only; errors say how to fix the problem.",
  `<div class="fields">
<div class="field"><label>Team name</label><div class="input">For example, Product team</div><div class="help">Shown on every plan.</div></div>
<div class="field"><label>Team name</label><div class="input focus">Lumen product</div><div class="help">Focused</div></div>
<div class="field"><label>Work email</label><div class="input error">hana@lumen</div><div class="help error">Add the domain, for example hana@lumen.studio.</div></div>
<div class="field"><label>Week starts on</label><div class="input" style="justify-content:space-between;color:#0b1220">Monday<span style="color:#9aa1b1">&#9662;</span></div><div class="help">Select</div></div>
</div>`,
);

const CARDS = sheet(
  "07 Components",
  "Cards and badges",
  "Cards separate by tone, never by outline. Badges label state in a word or two.",
  `<div class="cards">
<div class="card"><span class="badge b1">Meeting</span><h3>Q4 roadmap kickoff</h3><p>Monday 10:00. Bring the three outcomes you want this quarter.</p></div>
<div class="card"><span class="badge b2">Focus</span><h3>Draft pricing page</h3><p>Two hours, protected. Moves automatically if a meeting lands.</p></div>
<div class="card"><span class="badge b3">Shipped</span><h3>Search filters</h3><p>Released Tuesday. Two customers already asked for saved filters.</p></div>
</div><div class="badges"><span class="badge b1">Meeting</span><span class="badge b2">Focus</span><span class="badge b3">Shipped</span><span class="badge b4">Review</span><span class="badge b5">Blocked</span><span class="badge b6">Someday</span></div>`,
);

export const BRAND_GUIDE: ExamplePage = {
  key: "canvas-brand-guide",
  title: "Brand style guide",
  parent: "handbook",
  content: boardsInRow(STYLES, [
    { id: "cover", title: "Cover", w: W, h: H, html: COVER },
    { id: "logo", title: "Logo", w: W, h: H, html: LOGO },
    { id: "colour", title: "Colour", w: W, h: H, html: COLOURS },
    { id: "type", title: "Typography", w: W, h: H, html: TYPOGRAPHY },
    { id: "spacing", title: "Spacing and radius", w: W, h: H, html: SPACING },
    { id: "buttons", title: "Buttons", w: W, h: H, html: BUTTONS },
    { id: "fields", title: "Form fields", w: W, h: H, html: FIELDS },
    { id: "cards", title: "Cards and badges", w: W, h: H, html: CARDS },
  ]),
};
