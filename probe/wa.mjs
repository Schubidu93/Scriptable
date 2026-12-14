// Erkundung der neuen WA-Bestenlisten: Filter anklicken und schauen, wie sich die Adresse ändert
import { chromium } from "playwright";
const browser = await chromium.launch();
const ua = await (await browser.newPage()).evaluate(() => navigator.userAgent);
const page = await browser.newPage({ userAgent: `${ua} Scriptable-Widget-Probe` });
await page.goto("https://worldathletics.org/en/stats/top-lists", { waitUntil: "networkidle", timeout: 60000 });
await page.waitForTimeout(2000);
const opts = async () => (await page.evaluate(() => [...document.querySelectorAll("[role=option], [role=menuitem], [role=listbox] li, [role=radio], label")].map(o => o.innerText.trim()).filter(Boolean))).slice(0, 120);
for (const [button, choice] of [["60 metres", "10 Kilometres"], ["Women Senior", "Men"], ["World", "Germany"], ["2026", "2025"]]) {
  try {
    await page.getByRole("button", { name: button, exact: true }).first().click({ timeout: 10000 });
    await page.waitForTimeout(1500);
    console.log(`OPTS ${button}: ${JSON.stringify(await opts())}`);
    const target = page.getByText(choice, { exact: false }).first();
    await target.click({ timeout: 10000 });
    await page.waitForLoadState("networkidle").catch(() => {});
    await page.waitForTimeout(2500);
    console.log(`URL nach ${choice}: ${page.url()}`);
  } catch (e) { console.log(`FEHLER ${button}: ${e.message.split("\n")[0]}`); await page.keyboard.press("Escape").catch(() => {}); }
}
try {
  await page.getByRole("button", { name: "More Filters" }).first().click({ timeout: 10000 });
  await page.waitForTimeout(1500);
  const panel = (await page.innerText("body")).replace(/\s+/g, " ");
  const i = panel.indexOf("More Filters");
  console.log(`MORE ${panel.slice(i, i + 2500)}`);
  console.log(`MOREOPTS ${JSON.stringify(await page.evaluate(() => [...document.querySelectorAll("input, select, [role=switch], [role=checkbox], [role=combobox]")].map(e => `${e.tagName}:${e.getAttribute("name") || e.id || ""}:${e.getAttribute("type") || ""}:${e.getAttribute("aria-label") || ""}:${e.value || ""}`)))}`);
} catch (e) { console.log(`FEHLER More: ${e.message.split("\n")[0]}`); }
// Aufbau einer Ergebniszeile
const row = await page.evaluate(() => {
  const el = [...document.querySelectorAll("a[href*='/athletes/']")][0];
  let r = el; for (let k = 0; k < 6 && r && r.parentElement; k++) { r = r.parentElement; if (r.innerText.split("\n").length > 6) break; }
  return r ? r.outerHTML.slice(0, 3000) : "keine";
});
console.log(`ROW ${row.replace(/\s+/g, " ")}`);
console.log(`TEXT ${(await page.innerText("body")).replace(/\s+/g, " ").slice(600, 1500)}`);
await browser.close();
