import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { HOME_SHARE_IMAGE } from "../lib/home";
import { SHARE_IMAGE_SIZE } from "../lib/metadata";

const CHROME =
  process.env.CHROME_PATH ?? "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";

const STAR = "M20 0 25.9 14.1 40 20 25.9 25.9 20 40 14.1 25.9 0 20 14.1 14.1z";

const door = `<div class="box door"><svg viewBox="0 0 40 40"><path d="${STAR}"/><path d="${STAR}" transform="rotate(45 20 20)"/></svg></div>`;

function open(name: string, color: string) {
  return `<div class="box" style="background:var(--in-${color})">${name}</div>`;
}

const { width, height } = SHARE_IMAGE_SIZE;
const html = `<!doctype html>
<meta charset="utf-8">
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Kufam:wght@600;700&display=block">
<style>
${readFileSync("app/palette.css", "utf8")}
* { box-sizing: border-box; }
body { margin: 0; width: ${width}px; height: ${height}px; padding: 44px 52px 0; background: linear-gradient(var(--wall) 540px, var(--floor) 540px); font-family: Kufam; color: var(--in-ink); }
.top { height: 34px; margin: 0 -16px; background: linear-gradient(var(--lacquer-lit) 24px, var(--lacquer-deep) 24px); }
.body { display: grid; grid-template: 1fr 1fr / 2.5fr 1fr 1fr; gap: 14px; height: 480px; padding: 14px; background: var(--lacquer); }
.head { grid-row: span 2; position: relative; overflow: hidden; padding: 44px 40px; background: var(--lacquer-deep); color: var(--pale); }
.name { font-size: 104px; font-weight: 700; letter-spacing: -0.03em; line-height: 1; }
.what { margin-top: 28px; font-size: 41px; font-weight: 600; line-height: 1.2; }
.arabic { position: absolute; right: 24px; bottom: -14px; color: var(--lacquer-lit); font-size: 112px; font-weight: 700; line-height: 1; }
.box { padding: 26px 24px; box-shadow: inset 0 9px 0 var(--in-shade), inset 9px 0 0 var(--in-shade); font-size: 34px; font-weight: 600; }
.door { display: grid; place-items: center; background: linear-gradient(90deg, var(--lacquer-lit) calc(50% - 2px), var(--lacquer-line) 0 calc(50% + 2px), var(--lacquer-lit) 0); box-shadow: inset 0 0 0 12px var(--lacquer-lit), inset 0 0 0 15px var(--lacquer-line); }
.door svg { width: 96px; fill: var(--brass); }
.foot { display: flex; justify-content: space-between; height: 34px; }
.foot i { width: 84px; background: var(--lacquer); }
</style>
<div class="top"></div>
<div class="body">
  <div class="head"><div class="arabic" dir="rtl">خزانة</div><div class="name">Khizana</div>
  <div class="what">Your small apps<br>in one cabinet.<br>You hold the keys.</div></div>
  ${open("Work", "work")}${door}${open("Gym", "gym")}${open("Pages", "pages")}
</div>
<div class="foot"><i></i><i></i></div>`;

const work = mkdtempSync(join(tmpdir(), "share-card-"));
try {
  const page = join(work, "card.html");
  writeFileSync(page, html);
  execFileSync(CHROME, [
    "--headless=new",
    `--user-data-dir=${join(work, "profile")}`,
    "--hide-scrollbars",
    `--window-size=${width},${height}`,
    "--virtual-time-budget=5000",
    `--screenshot=${resolve(`public${HOME_SHARE_IMAGE.path}`)}`,
    `file://${page}`,
  ]);
} finally {
  rmSync(work, { recursive: true, force: true });
}
