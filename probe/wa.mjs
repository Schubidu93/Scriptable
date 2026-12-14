// Neuer WA-Kalender: wohin leitet die alte Adresse, stehen die Termine im Quelltext oder erst im Browser?
import { chromium } from "playwright";
const old = "https://worldathletics.org/competition/calendar-results?startDate=2026-12-14&endDate=2027-12-14&disciplineId=2&rankingCategoryId=4";
const res = await fetch(old, { headers: { "User-Agent": "Mozilla/5.0 Scriptable-Widget-Probe" } });
const html = await res.text();
console.log("FETCH", res.status, res.url, html.length, "next", html.includes("__NEXT_DATA__"), "valencia", (html.match(/Valencia|Marathon/g) || []).length);
const browser = await chromium.launch();
const ua = await (await browser.newPage()).evaluate(() => navigator.userAgent);
const page = await browser.newPage({ userAgent: `${ua} Scriptable-Widget-Probe`, viewport: { width: 1400, height: 1000 } });
for (const url of [old, "https://www.worldathletics.org/en/competitions/calendar?toggle=upcoming&rankingCategoryId=4"]) {
  await page.goto(url, { waitUntil: "networkidle", timeout: 60000 }).catch(e => console.log("goto", e.message));
  await page.waitForTimeout(2500);
  console.log(`URL ${url} → ${page.url()}`);
  console.log("LABELS", JSON.stringify(await page.evaluate(() => [...document.querySelectorAll("button[role=combobox][aria-label]")].map(b => `${b.getAttribute("aria-label")}=${b.innerText.trim()}`))));
  const t = (await page.innerText("body")).replace(/\s+/g, " ");
  const i = t.search(/Calendar|Upcoming/i);
  console.log("TEXT", t.slice(Math.max(0, i), i + 2500));
  console.log("LINKS", JSON.stringify([...new Set(await page.evaluate(() => [...document.querySelectorAll("a[href*='/competitions/'], a[href*='/competition/']")].map(a => a.getAttribute("href"))))].slice(0, 15)));
}
await browser.close();
