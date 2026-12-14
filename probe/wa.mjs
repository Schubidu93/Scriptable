import { chromium } from "playwright";
const browser = await chromium.launch();
const ua = await (await browser.newPage()).evaluate(() => navigator.userAgent);
const page = await browser.newPage({ userAgent: `${ua} Scriptable-Widget-Probe`, viewport: { width: 1400, height: 1000 } });
await page.goto("https://www.worldathletics.org/en/stats/top-lists?year=2026&gender=women&discipline=60m", { waitUntil: "networkidle", timeout: 60000 });
await page.waitForTimeout(1500);
const more = page.getByRole("button", { name: /More Filters/i });
await more.first().focus(); await page.keyboard.press("Enter"); await page.waitForTimeout(1500);
const info = await page.evaluate(() => {
  const b = document.querySelector("button[aria-label='Timing']");
  let p = b; for (let i = 0; i < 4 && p.parentElement; i++) p = p.parentElement;
  return [...p.querySelectorAll("*")].filter(e => e.getAttribute("aria-label") || e.getAttribute("role") || e.tagName === "INPUT" || /date|from|to\b|start|end/i.test(e.getAttribute("placeholder") || ""))
    .map(e => `${e.tagName}|role=${e.getAttribute("role")}|aria=${e.getAttribute("aria-label")}|ph=${e.getAttribute("placeholder")}|text=${(e.innerText || "").trim().slice(0, 40)}`);
});
console.log("ELEMS", JSON.stringify(info));
const all = await page.evaluate(() => [...document.querySelectorAll("[aria-label]")].map(e => e.getAttribute("aria-label")).filter(a => /date|start|end|from|period|range|calendar/i.test(a)));
console.log("DATEARIA", JSON.stringify(all));
// Best by athlete per Tastatur auf "All"
const bba = page.locator("button[aria-label^='Best by']");
console.log("BBA", await bba.count(), await bba.first().getAttribute("aria-label").catch(() => ""));
await bba.first().focus(); await page.keyboard.press("Enter"); await page.waitForTimeout(1000);
const opts = (await page.locator("[role=option]").allInnerTexts()).map(t => t.trim());
console.log("BBAOPTS", JSON.stringify(opts));
const i = opts.findIndex(o => /all/i.test(o));
if (i >= 0) { await page.locator("[role=option]").nth(i).focus(); await page.keyboard.press("Enter"); await page.waitForTimeout(2500); }
console.log("AFTER", page.url(), JSON.stringify((await page.locator("[role=row][row-index]").allInnerTexts()).slice(0, 3).map(t => t.replace(/\s+/g, " "))));
await browser.close();
