import { chromium } from "playwright";
const browser = await chromium.launch();
const ua = await (await browser.newPage()).evaluate(() => navigator.userAgent);
const page = await browser.newPage({ userAgent: `${ua} Scriptable-Widget-Probe`, viewport: { width: 1400, height: 1000 } });
await page.goto("https://www.worldathletics.org/en/stats/top-lists?year=2026&gender=men&discipline=800m", { waitUntil: "networkidle", timeout: 60000 });
await page.waitForTimeout(2000);
async function openByKeyboard(label) {
  await page.locator(`button[aria-label="${label}"]`).first().focus();
  await page.keyboard.press("Enter");
  await page.waitForTimeout(1500);
  const opts = await page.evaluate(() => [...document.querySelectorAll("[role=option], [role=menuitemradio], [role=menuitem]")].map(o => o.innerText.trim().replace(/\s+/g, " ")));
  console.log(`OPTS ${label} (${opts.length}): ${JSON.stringify(opts)}`);
  return opts;
}
try { await openByKeyboard("Event"); await page.keyboard.press("Escape"); await page.waitForTimeout(500); } catch (e) { console.log("FEHLER Event", e.message.split("\n")[0]); }
try {
  const opts = await openByKeyboard("Area");
  // per Tastatur zur Option "Countries" (o. ä.) gehen und auswählen
  const idx = opts.findIndex(o => /countr/i.test(o));
  for (let i = 0; i <= idx; i++) await page.keyboard.press("ArrowDown");
  await page.keyboard.press("Enter");
  await page.waitForLoadState("networkidle").catch(() => {});
  await page.waitForTimeout(2500);
  console.log("URL nach Area", page.url());
  console.log("LABELS", JSON.stringify(await page.evaluate(() => [...document.querySelectorAll("button[aria-label]")].slice(0, 12).map(b => `${b.getAttribute("aria-label")}=${b.innerText.trim()}`))));
} catch (e) { console.log("FEHLER Area", e.message.split("\n")[0]); }
await browser.close();
