// Land + Zeitraum auf der All-time-Seite: beide Reihenfolgen testen (nur Tastatur/Eingabefelder)
import { chromium } from "playwright";
const sleep = ms => new Promise(r => setTimeout(r, ms));
const SITE = "https://www.worldathletics.org/en/stats/top-lists/all-time";
const browser = await chromium.launch();
const page = await (await browser.newContext()).newPage();
page.on("request", r => { if (r.resourceType() === "fetch" && /worldathletics/.test(r.url()) && r.method() === "POST") console.log("REQ", r.url().slice(0, 200), (r.postData() || "").slice(0, 300)); });
async function settle() {
  await sleep(800);
  await page.waitForLoadState("networkidle", { timeout: 6000 }).catch(() => {});
  await page.waitForFunction(() => { let c = document.querySelector("[role=row][row-index='0'] [role=gridcell][col-id='result']"); return c && c.innerText.replace(/[\s​-‍﻿]/g, "").length > 0; }, null, { timeout: 10000 }).catch(() => {});
}
async function rows(tag) {
  let r = await page.$$eval("[role=row][row-index]", rs => rs.slice(0, 5).map(r => [...r.querySelectorAll("[role=gridcell]")].map(c => `${c.getAttribute("col-id")}=${c.innerText.trim().replace(/\s+/g, " ")}`).filter(s => /^(result|athleteName|3)=/.test(s)).join(" | ")));
  let labels = await page.$$eval("button[role=combobox]", bs => bs.map(b => `${b.getAttribute("aria-label")}:${b.innerText.trim()}`));
  let vals = await page.$$eval("input.filter-date-input", is => is.map(i => i.value));
  let empty = await page.$$eval("body", b => (b[0].innerText.match(/no (results|rows|data)[^\n]*/i) || [""])[0]);
  console.log(`== ${tag}\nLABELS ${labels.join(" ; ")} DATES ${vals}\nEMPTY ${empty}\n` + r.join("\n"));
}
async function choose(label, re, wait = true) {
  let b = page.locator(`button[role=combobox][aria-label="${label}"]`).first();
  await b.waitFor({ timeout: 8000 }).catch(() => {});
  if (!(await b.count())) return console.log("kein Knopf", label);
  await b.focus(); await page.keyboard.press("Enter");
  let o = page.locator("[role=option]"); await o.first().waitFor({ timeout: 8000 }).catch(() => {});
  let t = (await o.allInnerTexts()).map(s => s.trim()); let i = t.findIndex(s => re.test(s));
  if (i < 0) { console.log("Optionen", label, t.slice(0, 12).join(",")); return page.keyboard.press("Escape"); }
  await o.nth(i).focus(); await page.keyboard.press("Enter"); if (wait) await settle();
}
async function more() { let m = page.getByRole("button", { name: /More Filters/i }).first(); if (await m.count()) { await m.focus(); await page.keyboard.press("Enter"); await sleep(1000); } }
async function dates() { let d = page.locator("input.filter-date-input"); await d.nth(1).waitFor({ timeout: 8000 }).catch(() => {}); await d.nth(0).fill("2026-12-07"); await sleep(300); await d.nth(1).fill("2026-12-14"); await settle(); await sleep(1500); await settle(); }
async function germany() { await choose("Area", /federations/i, false); await choose("Choose Region", /^germany$/i); }

console.log("### A: Land, dann Zeitraum");
await page.goto(`${SITE}?gender=men&discipline=mar`, { waitUntil: "domcontentloaded" }); await settle();
await germany(); await rows("A nach Land");
await more(); await choose("Best by athlete", /^all$/i); await dates(); await rows("A nach Zeitraum");

console.log("### B: Zeitraum, dann Land");
await page.goto(`${SITE}?gender=men&discipline=mar`, { waitUntil: "domcontentloaded" }); await settle();
await more(); await dates(); await rows("B nach Zeitraum");
await germany(); await rows("B nach Land");

console.log("### C: Limit by Country");
await page.goto(`${SITE}?gender=men&discipline=mar`, { waitUntil: "domcontentloaded" }); await settle();
await more(); await dates(); await choose("Limit by Country", /germany/i); await rows("C Limit by Country");
await browser.close();
