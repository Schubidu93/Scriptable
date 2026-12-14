// Erkundung der neuen WA-Bestenlisten im Browser: was wird angezeigt, welche Filter gibt es?
import { chromium } from "playwright";
const URLS = [
  "https://worldathletics.org/records/toplists/road-running/10-kilometres/all/men/senior/2026?regionType=world&page=1&bestResultsOnly=true",
  "https://worldathletics.org/en/stats/top-lists?discipline=10km",
];
const browser = await chromium.launch();
const ua = await (await browser.newPage()).evaluate(() => navigator.userAgent);
const page = await browser.newPage({ userAgent: `${ua} Scriptable-Widget-Probe` });
for (const url of URLS) {
  console.log(`\n===== ${url}`);
  const res = await page.goto(url, { waitUntil: "networkidle", timeout: 60000 }).catch(e => (console.log("goto", e.message), null));
  console.log("STATUS", res?.status(), "FINAL", page.url());
  await page.waitForTimeout(3000);
  const text = (await page.innerText("body").catch(() => "")).replace(/\s+/g, " ");
  console.log("TEXT", text.slice(0, 2500));
  const info = await page.evaluate(() => ({
    tables: [...document.querySelectorAll("table")].map(t => ({
      head: [...t.querySelectorAll("th")].map(h => h.innerText.trim()),
      rows: [...t.querySelectorAll("tbody tr")].slice(0, 3).map(r => [...r.querySelectorAll("td")].map(td => td.innerText.trim() + (td.querySelector("a") ? ` <${td.querySelector("a").getAttribute("href")}>` : ""))),
      count: t.querySelectorAll("tbody tr").length,
    })),
    selects: [...document.querySelectorAll("select")].map(s => ({ name: s.name || s.id, options: [...s.options].slice(0, 60).map(o => `${o.value}=${o.text}`) })),
    buttons: [...document.querySelectorAll("button, [role=combobox], [role=tab]")].map(b => b.innerText.trim()).filter(Boolean).slice(0, 60),
    links: [...new Set([...document.querySelectorAll("a[href*='top-lists'], a[href*='toplists']")].map(a => a.getAttribute("href")))].slice(0, 40),
  }));
  console.log("INFO", JSON.stringify(info).slice(0, 6000));
  await page.waitForTimeout(2000);
}
await browser.close();
