import { chromium } from "playwright";
const browser = await chromium.launch();
const ua = await (await browser.newPage()).evaluate(() => navigator.userAgent);
const page = await browser.newPage({ userAgent: `${ua} Scriptable-Widget-Probe`, viewport: { width: 1400, height: 1000 } });
const rows = async () => (await page.locator("[role=row][row-index]").allInnerTexts()).slice(0, 4).map(t => t.replace(/\s+/g, " "));
const base = "https://www.worldathletics.org/en/stats/top-lists?year=2026&gender=women&discipline=60m";
for (const q of ["", "&startDate=2026-12-01&endDate=2026-12-14", "&firstDay=2026-12-01&lastDay=2026-12-14", "&from=2026-12-01&to=2026-12-14", "&bestResultsOnly=false&startDate=2026-12-01&endDate=2026-12-14", "&pageSize=100"]) {
  await page.goto(base + q, { waitUntil: "networkidle", timeout: 60000 });
  await page.waitForTimeout(1500);
  console.log(`TRY ${q} → ${page.url().replace(base, "…")} | n=${await page.locator("[role=row][row-index]").count()} | ${JSON.stringify(await rows())}`);
}
await page.goto(base, { waitUntil: "networkidle", timeout: 60000 });
const more = page.getByRole("button", { name: /More Filters/i });
await more.first().focus(); await page.keyboard.press("Enter"); await page.waitForTimeout(1500);
const filterText = await page.evaluate(() => {
  const b = [...document.querySelectorAll("button[aria-label='Timing']")][0];
  let p = b; for (let i = 0; i < 6 && p.parentElement; i++) p = p.parentElement;
  return { text: p.innerText.replace(/\s+/g, " ").slice(0, 800), html: p.outerHTML.replace(/class="[^"]*"/g, "").replace(/\s+/g, " ").slice(0, 3000) };
});
console.log("PANEL", filterText.text);
console.log("PANELHTML", filterText.html);
await browser.close();
