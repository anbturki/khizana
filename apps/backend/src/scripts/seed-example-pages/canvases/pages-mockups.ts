import { STYLES_TARGET } from "@khizana/shared/host";
import { CANVAS_EDIT_KINDS } from "../../../modules/pages/application/canvas-edit-schema";
import { boardsInRow, FRAMES } from "../boards/layout";
import type { ExamplePage } from "../example-types";

const STYLES = `
:root{--ink:#1f2328;--muted:#656d76;--line:#e8eaed;--soft:#f6f8fa;--accent:#0d9488}
.shell{height:100%;display:flex;background:#fff;color:var(--ink)}
.tree{width:260px;padding:20px 12px;background:var(--soft);display:flex;flex-direction:column;gap:2px;font-size:14px}
.tree .space{padding:6px 10px 14px;font-weight:700}
.tree span{padding:6px 10px;border-radius:8px;color:var(--muted)}
.tree span.in{padding-left:26px}
.tree span.in2{padding-left:42px}
.tree span.on{background:#fff;color:var(--ink);box-shadow:0 1px 2px rgba(0,0,0,.06)}
.page{flex:1;display:flex;flex-direction:column;min-width:0}
.bar{display:flex;align-items:center;justify-content:space-between;padding:14px 32px;font-size:13px;color:var(--muted)}
.mode{display:flex;padding:3px;border-radius:9px;background:var(--soft)}
.mode b{padding:6px 14px;border-radius:7px;font-weight:600;color:var(--muted)}
.mode b.on{background:#fff;color:var(--ink);box-shadow:0 1px 2px rgba(0,0,0,.08)}
.content{flex:1;display:grid;grid-template-columns:1fr 220px;gap:48px;padding:24px 72px 0;min-height:0}
.doc h1{font-size:40px;letter-spacing:-.02em}
.doc .meta{margin-top:10px;font-size:13px;color:var(--muted)}
.doc h2{margin-top:32px;font-size:22px}
.doc p,.doc li{margin-top:10px;font-size:16px;line-height:1.7;color:#30363d}
.doc ul{margin-top:6px}
.doc li{padding-left:18px;position:relative}
.doc li::before{content:"";position:absolute;left:2px;top:12px;width:6px;height:6px;border-radius:50%;background:var(--accent)}
.outline{font-size:13px;display:flex;flex-direction:column;gap:10px;padding-top:12px}
.outline b{font-size:11px;letter-spacing:.1em;text-transform:uppercase;color:var(--muted)}
.outline span{color:var(--muted);padding-left:12px;border-left:2px solid var(--line)}
.outline span.on{color:var(--ink);border-left-color:var(--accent)}
.editing .doc{padding:20px 24px;border-radius:12px;background:var(--soft)}
.toolbar{display:flex;gap:6px;margin-bottom:18px}
.toolbar i{width:30px;height:30px;border-radius:7px;background:#fff;font-style:normal;font-size:13px;font-weight:700;display:flex;align-items:center;justify-content:center;color:var(--muted)}
.caret{display:inline-block;width:2px;height:20px;background:var(--accent);vertical-align:middle}
.slash{margin-top:8px;width:260px;padding:6px;border-radius:12px;border:1px solid var(--line);background:#fff;box-shadow:0 12px 32px rgba(0,0,0,.12);font-size:14px}
.slash div{padding:8px 10px;border-radius:8px}
.slash div.on{background:var(--soft)}
.slash small{display:block;color:var(--muted);font-size:12px}
.links{padding:48px 56px;height:100%;background:#fff;color:var(--ink)}
.links h2{font-size:26px}
.link{margin-top:16px;padding:18px 20px;border-radius:12px;background:var(--soft)}
.link b{display:block;font-size:15px}
.link span{display:block;margin-top:6px;font-size:14px;color:var(--muted);line-height:1.5}
.link mark{background:#ccfbf1;color:inherit;padding:0 2px;border-radius:3px}`;

const TREE = `<aside class="tree"><div class="space">Work</div><span>Engineering handbook</span><span>Projects</span><span class="in on">Pages redesign</span><span class="in2">Kickoff notes</span><span class="in2">Decision: read mode</span><span class="in">Search v2</span></aside>`;

const DOC = `<div class="doc"><h1>Pages redesign</h1><div class="meta">Edited 2 hours ago by Lina &middot; 6 min read</div>
<h2>Problem</h2><p>Pages are hard to read once they grow past a screen. There is no outline, no way to see what links here, and editing is always on.</p>
<h2>Goals</h2><ul><li>A read mode by default, with edit one click away.</li><li>An outline of headings beside long pages.</li><li>Backlinks at the bottom of every page.</li></ul>
<h2>Timeline</h2><p>Week 1 read and edit modes, week 2 outline and backlinks, week 3 polish.</p></div>`;

const OUTLINE = `<nav class="outline"><b>On this page</b><span class="on">Problem</span><span>Goals</span><span>Timeline</span></nav>`;

const READ_MODE = `<div class="shell">${TREE}<div class="page"><div class="bar"><span>Work / Projects / Pages redesign</span><div class="mode"><b class="on">Read</b><b>Edit</b></div></div><div class="content">${DOC}${OUTLINE}</div></div></div>`;

const EDIT_MODE = `<div class="shell editing">${TREE}<div class="page"><div class="bar"><span>Work / Projects / Pages redesign</span><div class="mode"><b>Read</b><b class="on">Edit</b></div></div><div class="content"><div class="doc"><div class="toolbar"><i>B</i><i>I</i><i>H</i><i>&#8801;</i><i>&lt;&gt;</i></div><h1>Pages redesign</h1>
<h2>Problem</h2><p>Pages are hard to read once they grow past a screen.</p><p>/<span class="caret"></span></p>
<div class="slash"><div class="on">Heading<small>Section title</small></div><div>Checklist<small>Track tasks</small></div><div>Link to page<small>Mention another page</small></div><div>Code<small>Fenced block</small></div></div></div>${OUTLINE}</div></div></div>`;

const BACKLINKS_BOARD = {
  id: "backlinks",
  title: "Backlinks panel",
  x: 3120,
  y: 0,
  w: 720,
  h: 900,
  html: `<div class="links"><h2>Linked from 3 pages</h2>
<div class="link"><b>Kickoff notes</b><span>We agreed the <mark>Pages redesign</mark> ships read mode first.</span></div>
<div class="link"><b>Decision: read mode</b><span>Context: the <mark>Pages redesign</mark> brief asked for a read mode by default.</span></div>
<div class="link"><b>Week 46</b><span>Review <mark>Pages redesign</mark> mockups with Lina on Thursday.</span></div></div>`,
};

export const PAGES_MOCKUPS: ExamplePage = {
  key: "canvas-pages-mockups",
  title: "Read and edit mockups",
  parent: "pages-redesign",
  content: boardsInRow(STYLES, [
    { id: "read", title: "Read mode", ...FRAMES.desktop, html: READ_MODE },
    { id: "edit", title: "Edit mode", ...FRAMES.desktop, html: EDIT_MODE },
  ]),
  canvasRevisions: [
    [
      {
        kind: CANVAS_EDIT_KINDS.patch,
        board: STYLES_TARGET,
        find: "--accent:#0d9488",
        replace: "--accent:#4f46e5",
      },
      {
        kind: CANVAS_EDIT_KINDS.patch,
        board: STYLES_TARGET,
        find: ".link mark{background:#ccfbf1",
        replace: ".link mark{background:#e0e7ff",
      },
    ],
    [{ kind: CANVAS_EDIT_KINDS.addBoard, board: BACKLINKS_BOARD }],
  ],
};
