import { chromium } from "playwright";
const browser = await chromium.launch();
const ua = await (await browser.newPage()).evaluate(() => navigator.userAgent);
const page = await browser.newPage({ userAgent: `${ua} Scriptable-Widget-Probe` });
await page.goto("https://worldathletics.org/en/stats/top-lists", { waitUntil: "networkidle", timeout: 60000 });
await page.waitForTimeout(2000);
const visible = async () => page.evaluate(() => [...document.querySelectorAll("body *")]
  .filter(e => e.children.length === 0 && e.offsetParent && e.innerText && e.innerText.trim().length < 40)
  .map(e => e.innerText.trim()));
const before = new Set(await visible());
async function tryFilter(label, choice) {
  try {
    await page.locator(`button[aria-label="${label}"]`).first().click({ timeout: 8000 });
    await page.waitForTimeout(1500);
    const now = (await visible()).filter(t => !before.has(t));
    console.log(`OPTS ${label}: ${JSON.stringify([...new Set(now)].slice(0, 80))}`);
    if (choice) {
      await page.getByText(choice, { exact: true }).last().click({ timeout: 8000 });
      await page.waitForTimeout(800);
      const apply = page.getByRole("button", { name: /apply|show results|done|confirm/i });
      if (await apply.count()) await apply.first().click({ timeout: 5000 }).catch(() => {});
      await page.waitForLoadState("networkidle").catch(() => {});
      await page.waitForTimeout(2500);
      console.log(`URL ${label}=${choice}: ${page.url()}`);
    } else await page.keyboard.press("Escape");
  } catch (e) { console.log(`FEHLER ${label}: ${e.message.split("\n")[0]}`); await page.keyboard.press("Escape").catch(() => {}); }
}
console.log("LABELS", JSON.stringify(await page.evaluate(() => [...document.querySelectorAll("button[aria-label]")].map(b => `${b.getAttribute("aria-label")}|${b.innerText.trim()}`))));
await tryFilter("Event", "10 Kilometres");
await tryFilter("Gender and Category", "Men");
await tryFilter("Area", "Germany");
await tryFilter("Best by Athlete", null);
await tryFilter("Season", null);
console.log("FINAL", page.url());
console.log("TEXT", (await page.innerText("body")).replace(/\s+/g, " ").slice(560, 1300));
console.log("ROWS", await page.locator("[role=row][row-index]").count());
await browser.close();
