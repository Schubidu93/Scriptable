import { chromium } from "playwright";
const browser = await chromium.launch();
const ua = await (await browser.newPage()).evaluate(() => navigator.userAgent);
const page = await browser.newPage({ userAgent: `${ua} Scriptable-Widget-Probe`, viewport: { width: 1400, height: 1000 } });
const labels = () => page.evaluate(() => [...document.querySelectorAll("button[aria-label]")].filter(b => !/^(Open|Sign in|Page|First|Previous|Next|Last|Back|Pos )/.test(b.getAttribute("aria-label"))).map(b => `${b.getAttribute("aria-label")}=${b.innerText.trim()}`).join(" ; "));
async function optionTexts(label) {
  await page.locator(`button[aria-label="${label}"]`).first().focus();
  await page.keyboard.press("Enter");
  await page.waitForTimeout(1000);
  return (await page.locator("[role=option], [role=menuitemradio]").allInnerTexts()).map(t => t.trim());
}
async function choose(label, i) {
  const opts = page.locator("[role=option], [role=menuitemradio]");
  await opts.nth(i).focus();
  await page.keyboard.press("Enter");
  await page.waitForTimeout(1200);
}
const WANT = /^(60|100|200|400|800|1500|3000|5000|10,000) metres$|^Mile$|hurdles$|^3000 metres steeplechase$|^(High|Long|Triple) jump$|^Pole vault$|^(Shot put|Discus throw|Hammer throw|Javelin throw)$|athlon|road$|^Half marathon$|^Marathon$|kilometres race walk$|^Half marathon Race Walk$|^Marathon Race Walk$/i;
for (const gender of ["men", "women"]) {
  await page.goto(`https://www.worldathletics.org/en/stats/top-lists?year=2026&gender=${gender}&discipline=800m`, { waitUntil: "networkidle", timeout: 60000 });
  await page.waitForTimeout(1500);
  const texts = await optionTexts("Event");
  await page.keyboard.press("Escape");
  const map = {};
  for (let i = 0; i < texts.length; i++) {
    if (!WANT.test(texts[i])) continue;
    await optionTexts("Event");
    await choose("Event", i);
    map[texts[i]] = new URL(page.url()).searchParams.get("discipline");
  }
  console.log(`SLUGS ${gender} ${JSON.stringify(map)}`);
}
// Zusatzfilter
const more = page.getByRole("button", { name: /More Filters/i });
console.log("MOREBTN", await more.count());
if (await more.count()) { await more.first().focus(); await page.keyboard.press("Enter"); await page.waitForTimeout(1500); }
console.log("LABELS", await labels());
console.log("INPUTS", JSON.stringify(await page.evaluate(() => [...document.querySelectorAll("input, [role=spinbutton], [aria-label*=date i]")].map(e => `${e.tagName}|${e.getAttribute("type")}|${e.getAttribute("name")}|${e.getAttribute("aria-label")}|${e.getAttribute("placeholder")}|${e.value || ""}`))));
for (const l of ["Best by Athlete", "Page Size", "Limit by Country"]) {
  try { console.log(`OPTS ${l}: ${JSON.stringify(await optionTexts(l))}`); await page.keyboard.press("Escape"); } catch (e) { console.log(`FEHLER ${l}: ${e.message.split("\n")[0]}`); }
}
await page.goto("https://www.worldathletics.org/en/stats/top-lists/all-time?gender=men&discipline=800m", { waitUntil: "networkidle", timeout: 60000 });
await page.waitForTimeout(2000);
console.log(`ALLTIME ${page.url()} | ${await labels()} | ${(await page.locator("[role=row][row-index='0']").first().innerText().catch(() => "")).replace(/\s+/g, " ")}`);
await browser.close();
