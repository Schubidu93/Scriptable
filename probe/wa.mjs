import { chromium } from "playwright";
const browser = await chromium.launch();
const ua = await (await browser.newPage()).evaluate(() => navigator.userAgent);
const page = await browser.newPage({ userAgent: `${ua} Scriptable-Widget-Probe`, viewport: { width: 1400, height: 1000 } });
for (const q of ["rankingCategoryId=7&countryCode=GER", "rankingCategoryId=1&areaCode=EUR", "rankingCategoryId=6"]) {
  await page.goto(`https://www.worldathletics.org/en/competitions/calendar-results?toggle=upcoming&${q}`, { waitUntil: "networkidle", timeout: 60000 });
  await page.waitForTimeout(2000);
  const labels = await page.evaluate(() => [...document.querySelectorAll("button[role=combobox][aria-label]")].map(b => b.getAttribute("aria-label")).join(" ; "));
  const t = (await page.innerText("body")).replace(/\s+/g, " ");
  const i = t.indexOf("results Date");
  console.log(`Q ${q} | ${labels} | ${t.slice(Math.max(0, i - 10), i + 700)}`);
  const struct = await page.evaluate(() => {
    const rows = [...document.querySelectorAll("[role=row][row-index]")];
    if (rows.length) return "GRID " + rows.length + " " + JSON.stringify([...rows[0].querySelectorAll("[col-id]")].map(c => [c.getAttribute("col-id"), c.innerText.trim().replace(/\s+/g, " "), (c.querySelector("a") || {}).href || ""]));
    const tr = [...document.querySelectorAll("tbody tr")];
    if (tr.length) return "TABLE " + tr.length + " " + tr[0].outerHTML.replace(/class="[^"]*"/g, "").replace(/\s+/g, " ").slice(0, 1500);
    return "NONE";
  });
  console.log(`S ${struct.slice(0, 1800)}`);
}
await browser.close();
