import { chromium } from "playwright";
const browser = await chromium.launch();
const ua = await (await browser.newPage()).evaluate(() => navigator.userAgent);
const page = await browser.newPage({ userAgent: `${ua} Scriptable-Widget-Probe`, viewport: { width: 1400, height: 1000 } });
const base = "https://www.worldathletics.org/en/stats/top-lists?year=2026&gender=men";
for (const q of [
  "&disciplineCategory=road-running&discipline=10-kilometres-road",
  "&disciplineCategory=road-running&discipline=10km-road",
  "&disciplineCategory=road-running&discipline=10km",
  "&disciplineCategory=road-running",
  "&discipline=800m",
  "&discipline=800m&regionType=countries&region=ger",
  "&discipline=800m&regionType=country&regionCode=ger",
  "&discipline=800m&regionType=countries&region=GER",
  "&discipline=800m&bestResultsOnly=false",
  "&discipline=marathon&disciplineCategory=road-running",
  "&discipline=half-marathon",
]) {
  await page.goto(base + q, { waitUntil: "networkidle", timeout: 60000 }).catch(() => {});
  await page.waitForTimeout(1500);
  const labels = await page.evaluate(() => [...document.querySelectorAll("button[aria-label]")].filter(b => /Season|Gender|Event|Area|Best|Limit/.test(b.getAttribute("aria-label"))).map(b => `${b.getAttribute("aria-label")}=${b.innerText.trim()}`));
  const rows = await page.locator("[role=row][row-index]").count();
  const first = (await page.locator("[role=row][row-index='0']").first().innerText().catch(() => "")).replace(/\s+/g, " ");
  console.log(`TRY ${q} → ${page.url().replace(base, "…").replace("https://www.worldathletics.org/en/stats/top-lists", "")} | ${labels.join(" ; ")} | rows ${rows} | ${first}`);
  await page.waitForTimeout(1500);
}
await browser.close();
