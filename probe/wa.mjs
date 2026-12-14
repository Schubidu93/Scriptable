import { chromium } from "playwright";
const browser = await chromium.launch();
const ua = await (await browser.newPage()).evaluate(() => navigator.userAgent);
const page = await browser.newPage({ userAgent: `${ua} Scriptable-Widget-Probe`, viewport: { width: 1400, height: 1000 } });
const base = "https://www.worldathletics.org/en/competitions/calendar-results?toggle=upcoming";
await page.goto(base, { waitUntil: "networkidle", timeout: 60000 });
await page.waitForTimeout(2000);
async function open(prefix) {
  const b = page.locator(`button[role=combobox][aria-label^="${prefix}"]`).first();
  await b.focus(); await page.keyboard.press("Enter"); await page.waitForTimeout(1200);
  return (await page.locator("[role=option]").allInnerTexts()).map(t => t.trim());
}
async function pick(prefix, re) {
  const opts = await open(prefix);
  console.log(`OPTS ${prefix}: ${JSON.stringify(opts).slice(0, 1200)}`);
  const i = opts.findIndex(o => re.test(o));
  if (i < 0) { await page.keyboard.press("Escape"); return; }
  await page.locator("[role=option]").nth(i).focus(); await page.keyboard.press("Enter");
  await page.waitForLoadState("networkidle").catch(() => {}); await page.waitForTimeout(2000);
  console.log(`URL ${prefix}→${opts[i]}: ${page.url()}`);
}
await pick("Discipline", /road running/i);
await pick("Discipline", /track and field/i);
await pick("Ranking category", /^A$|category a/i);
await pick("Area", /^area$/i);
console.log("LABELS", JSON.stringify(await page.evaluate(() => [...document.querySelectorAll("button[role=combobox][aria-label]")].map(b => `${b.getAttribute("aria-label")}=${b.innerText.trim()}`))));
await pick("Area:", /europe/i).catch(() => {});
const sub = await page.evaluate(() => [...document.querySelectorAll("button[role=combobox][aria-label]")].map(b => b.getAttribute("aria-label")));
const areaSub = sub.find(s => /^Area/.test(s) && !/World/.test(s) && s !== sub[0]);
if (areaSub) await pick(areaSub, /europe/i);
await pick(sub[0], /countr|federation/i);
const sub2 = await page.evaluate(() => [...document.querySelectorAll("button[role=combobox][aria-label]")].map(b => b.getAttribute("aria-label")));
console.log("SUB2", JSON.stringify(sub2));
const c = sub2.find(s => /countr/i.test(s) && s !== sub2[0]);
if (c) await pick(c, /^germany$/i);
console.log("ROWS", JSON.stringify((await page.innerText("main").catch(() => page.innerText("body"))).replace(/\s+/g, " ").slice(0, 1500)));
console.log("ROWHTML", (await page.evaluate(() => { const a = document.querySelector("a[href*='/en/competitions/'][href*='-7']"); let r = a; for (let i = 0; i < 5 && r.parentElement; i++) r = r.parentElement; return r.outerHTML.replace(/class="[^"]*"/g, "").replace(/\s+/g, " ").slice(0, 2000); }).catch(e => e.message)));
await browser.close();
