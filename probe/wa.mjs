import { chromium } from "playwright";
const UA = "Mozilla/5.0 Scriptable-Widget-Probe";
const html = await (await fetch("https://www.worldathletics.org/en/stats/top-lists", { headers: { "User-Agent": UA } })).text();
const chunks = [...new Set([...html.matchAll(/src="(\/en\/_next\/static\/chunks\/[^"]+\.js)"/g)].map(m => m[1]))];
for (const c of chunks) {
  const js = await (await fetch("https://www.worldathletics.org" + c, { headers: { "User-Agent": UA } })).text();
  for (const re of [/"toDisciplineQuerySlug",0,/g, /"toDisciplineCategoryQuerySlug",0,/g, /limitByCountry:/g, /bestResultsOnly:/g, /regionType:"/g, /"TOPLIST[A-Z_]*"/g]) {
    let n = 0;
    for (const m of js.matchAll(re)) {
      if (n++ > 1) break;
      const s = js.slice(Math.max(0, m.index - 150), m.index + 450).replace(/\s+/g, " ");
      if (/da2-|apiKey|x-api-key/i.test(s)) continue;
      console.log(`HIT ${re.source} ${s}`);
    }
  }
}
const browser = await chromium.launch();
const ua = await (await browser.newPage()).evaluate(() => navigator.userAgent);
const page = await browser.newPage({ userAgent: `${ua} Scriptable-Widget-Probe` });
for (const q of [
  "year=2026&gender=men&disciplineCategory=road-running&discipline=10-kilometres",
  "year=2026&gender=men&disciplineCategory=road-running&discipline=10-km",
  "year=2026&gender=men&discipline=10km",
]) {
  await page.goto(`https://www.worldathletics.org/en/stats/top-lists?${q}`, { waitUntil: "networkidle", timeout: 60000 });
  await page.waitForTimeout(2000);
  const labels = await page.evaluate(() => [...document.querySelectorAll("button[aria-label]")].slice(0, 8).map(b => `${b.getAttribute("aria-label")}=${b.innerText.trim()}`));
  const first = (await page.locator("[role=row][row-index='0']").first().innerText().catch(() => "")).replace(/\s+/g, " ");
  console.log(`TRY ${q} → ${page.url()} | ${labels.join(" ; ")} | ${first}`);
}
await browser.close();
