// Zeitraum-Filter auf der All-time-Seite testen (nur Tastatur/Eingabefelder, keine Cookie-Buttons)
import { chromium } from "playwright";
const sleep = ms => new Promise(r => setTimeout(r, ms));
const SITE = "https://www.worldathletics.org/en/stats/top-lists/all-time";
const browser = await chromium.launch();
const ctx = await browser.newContext();
const page = await ctx.newPage();
page.on("request", r => { if (["fetch", "xhr"].includes(r.resourceType()) && /top|stat|list|graphql|\?/.test(r.url())) console.log("REQ", r.method(), r.url().slice(0, 300)); });
async function settle() {
  await sleep(800);
  await page.waitForLoadState("networkidle", { timeout: 6000 }).catch(() => {});
  await page.waitForFunction(() => { let c = document.querySelector("[role=row][row-index='0'] [role=gridcell][col-id='result']"); return c && c.innerText.replace(/[\s​-‍﻿]/g, "").length > 0; }, null, { timeout: 10000 }).catch(() => {});
}
async function rows(tag) {
  let r = await page.$$eval("[role=row][row-index]", rs => rs.slice(0, 8).map(r => [...r.querySelectorAll("[role=gridcell]")].map(c => `${c.getAttribute("col-id")}=${c.innerText.trim().replace(/\s+/g, " ")}`).filter(s => /^(result|athleteName|3|venue)=/.test(s)).join(" | ")));
  let labels = await page.$$eval("button[role=combobox]", bs => bs.map(b => `${b.getAttribute("aria-label")}:${b.innerText.trim()}`));
  console.log(`== ${tag} URL ${page.url()}\nLABELS ${labels.join(" ; ")}\n` + r.join("\n"));
}
async function more() {
  let m = page.getByRole("button", { name: /More Filters/i }).first();
  if (await m.count()) { await m.focus(); await page.keyboard.press("Enter"); await sleep(1000); }
}
await page.goto(`${SITE}?gender=men&discipline=mar`, { waitUntil: "domcontentloaded" });
await settle(); await rows("start");
await more();
let inputs = await page.$$eval("input", is => is.map(i => `${i.type} class=${i.className.slice(0, 40)} aria=${i.getAttribute("aria-label")} name=${i.name} val=${i.value} min=${i.min} max=${i.max}`));
console.log("INPUTS\n" + inputs.join("\n"));
let dates = page.locator("input.filter-date-input");
console.log("DATEINPUTS", await dates.count());
if (await dates.count() >= 2) {
  await dates.nth(0).fill("2026-11-15"); await sleep(300);
  await dates.nth(1).fill("2026-12-14");
  await settle(); await sleep(2000); await settle();
  await rows("nach Zeitraum");
}
await page.goto(`${SITE}?gender=men&discipline=mar&startDate=2026-11-15&endDate=2026-12-14`, { waitUntil: "domcontentloaded" });
await settle(); await rows("URL startDate");
await browser.close();
