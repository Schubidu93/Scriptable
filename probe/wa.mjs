// Saison-Topliste: Zeilen je Seite, Blättern, virtuelle Zeilen (nur lesen/Tastatur)
import { chromium } from "playwright";
const sleep = ms => new Promise(r => setTimeout(r, ms));
const browser = await chromium.launch();
const page = await (await browser.newContext()).newPage();
async function settle() {
  await sleep(800); await page.waitForLoadState("networkidle", { timeout: 6000 }).catch(() => {});
  await page.waitForFunction(() => { let c = document.querySelector("[role=row][row-index='0'] [role=gridcell][col-id='result']"); return c && c.innerText.replace(/[\s​-‍﻿]/g, "").length > 0; }, null, { timeout: 10000 }).catch(() => {});
}
async function info(tag) {
  let d = await page.evaluate(() => {
    let rows = [...document.querySelectorAll("[role=row][row-index]")];
    let idx = rows.map(r => +r.getAttribute("row-index"));
    let pagerBtns = [...document.querySelectorAll("button[aria-label^='Page'], nav button, [class*=pagin] button")].map(b => b.getAttribute("aria-label") || b.innerText.trim()).slice(0, 20);
    let pagText = [...document.querySelectorAll("[class*=pagin], nav")].map(n => n.innerText.replace(/\s+/g, " ").trim()).filter(Boolean).slice(0, 5);
    let first = rows.find(r => r.getAttribute("row-index") === "0");
    let pos = r => r?.querySelector("[col-id=position]")?.innerText.trim();
    let last = rows.find(r => +r.getAttribute("row-index") === Math.max(...idx));
    let combos = [...document.querySelectorAll("button[role=combobox]")].map(b => `${b.getAttribute("aria-label")}:${b.innerText.trim()}`);
    let sel = [...document.querySelectorAll("select")].map(s => [...s.options].map(o => o.text).join("/"));
    return { n: rows.length, minI: Math.min(...idx), maxI: Math.max(...idx), firstPos: pos(first), lastPos: pos(last), lastRes: last?.querySelector("[col-id=result]")?.innerText.trim(), pagerBtns, pagText, combos, sel, h: document.documentElement.scrollHeight };
  });
  console.log(`== ${tag} URL ${page.url()}\n${JSON.stringify(d)}`);
}
await page.goto("https://www.worldathletics.org/en/stats/top-lists?year=2026&gender=men&discipline=60m", { waitUntil: "domcontentloaded" });
await settle(); await info("start");
await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight)); await sleep(1500); await info("nach Scrollen");
let p2 = page.locator(`button[aria-label="Page 2"]`).first();
console.log("Page2 Knopf", await p2.count());
if (await p2.count()) { await p2.focus(); await page.keyboard.press("Enter"); await settle(); await info("Seite 2"); }
await page.goto("https://www.worldathletics.org/en/stats/top-lists?year=2026&gender=men&discipline=60m&page=5", { waitUntil: "domcontentloaded" });
await settle(); await info("URL page=5");
await page.setViewportSize({ width: 1280, height: 4000 });
await page.goto("https://www.worldathletics.org/en/stats/top-lists?year=2026&gender=men&discipline=60m", { waitUntil: "domcontentloaded" });
await settle(); await info("hohes Fenster");
await browser.close();
