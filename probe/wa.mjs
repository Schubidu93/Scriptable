import { chromium } from "playwright";
const browser = await chromium.launch();
const ua = await (await browser.newPage()).evaluate(() => navigator.userAgent);
const page = await browser.newPage({ userAgent: `${ua} Scriptable-Widget-Probe`, viewport: { width: 1400, height: 1000 } });
const labels = () => page.evaluate(() => [...document.querySelectorAll("button[aria-label]")].filter(b => !/^(Open|Sign in|Page|First|Previous|Next|Last|Back|Pos )/.test(b.getAttribute("aria-label"))).map(b => `${b.getAttribute("aria-label")}=${b.innerText.trim()}`).join(" ; "));
const firstRow = async () => (await page.locator("[role=row][row-index='0']").first().innerText().catch(() => "")).replace(/\s+/g, " ");
async function choose(label, option) {
  await page.locator(`button[aria-label="${label}"]`).first().focus();
  await page.keyboard.press("Enter");
  await page.waitForTimeout(1200);
  const opts = page.locator("[role=option], [role=menuitemradio]");
  const texts = (await opts.allInnerTexts()).map(t => t.trim());
  const i = texts.findIndex(t => t.toLowerCase() === option.toLowerCase());
  if (i < 0) { console.log(`OPTS ${label}: ${JSON.stringify(texts).slice(0, 1500)}`); await page.keyboard.press("Escape"); return false; }
  await opts.nth(i).focus();
  await page.keyboard.press("Enter");
  await page.waitForLoadState("networkidle").catch(() => {});
  await page.waitForTimeout(2000);
  console.log(`CHOSE ${label}=${option} → ${page.url()}\n   ${await labels()}\n   ${await firstRow()}`);
  return true;
}
await page.goto("https://www.worldathletics.org/en/stats/top-lists?year=2026&gender=men&discipline=800m", { waitUntil: "networkidle", timeout: 60000 });
await page.waitForTimeout(2000);
await choose("Event", "10 kilometres road");
await choose("Area", "Federations");
await choose("Choose Region", "Germany").catch(e => console.log("FEHLER Region", e.message.split("\n")[0]));
await choose("Best by Athlete", "x");
// Weitere Filter: Datumsfelder und Seitengröße
const more = page.getByRole("button", { name: "More Filters" });
if (await more.count()) { await more.first().focus(); await page.keyboard.press("Enter"); await page.waitForTimeout(1500); }
console.log("INPUTS", JSON.stringify(await page.evaluate(() => [...document.querySelectorAll("input, [role=spinbutton], [role=group], [aria-label*=date i], [aria-label*=Date]")].map(e => `${e.tagName}|${e.getAttribute("type")}|${e.getAttribute("name")}|${e.getAttribute("aria-label")}|${e.getAttribute("placeholder")}|${e.value || ""}`))));
console.log("MORELABELS", await labels());
await page.goto("https://www.worldathletics.org/en/stats/top-lists/all-time?gender=men&discipline=800m", { waitUntil: "networkidle", timeout: 60000 });
await page.waitForTimeout(2000);
console.log(`ALLTIME ${page.url()} | ${await labels()} | ${await firstRow()}`);
await browser.close();
