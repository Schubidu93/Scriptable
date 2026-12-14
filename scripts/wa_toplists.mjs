// Gemeinsame Bausteine für die World-Athletics-Toplisten (Abruf, Tabellen lesen, Disziplinen).
// Genutzt von leichtathletik_woche.mjs und leichtathletik_rekorde.mjs.
//
// Seit Dezember 2026 lädt die neue WA-Website die Bestenlisten erst im Browser nach (im Seitenquelltext stehen keine
// Ergebnisse mehr). Deshalb öffnet ein unsichtbarer Browser (Playwright) die Seiten wie ein Besucher – mit ehrlicher
// Kennung und Pausen –, stellt Land/Europa und „alle Leistungen“ per Tastatur ein und liest die angezeigte Tabelle.
// Es werden keine Schlüssel aus dem Seitencode verwendet. Vorgehen wie in Schubidu93/FantasyAthletics (research/probe-site.ts).
// Die neue Seite kennt keinen Zeitraum-Filter mehr: Wer nur eine Woche braucht, filtert die Zeilen selbst nach Datum.

import { chromium } from "playwright";

export const SITE = "https://www.worldathletics.org/en/stats/top-lists";
export const CONCURRENCY = 4;
export const DEBUG = process.env.DEBUG === "1";

// [Gruppe, Disziplin in der URL, Anzeige, Umgebung (Standard "all")] – nicht vorhandene Seiten werden übersprungen
export const EVENTS = {
    women: [
        ["sprints", "60-metres", "60 m"], ["sprints", "100-metres", "100 m"], ["sprints", "200-metres", "200 m"],
        ["sprints", "400-metres", "400 m"], ["middlelong", "800-metres", "800 m"], ["middlelong", "1500-metres", "1500 m"],
        ["middlelong", "one-mile", "Meile"], ["middlelong", "3000-metres", "3000 m"], ["middlelong", "5000-metres", "5000 m"],
        ["middlelong", "10000-metres", "10.000 m"], ["hurdles", "60-metres-hurdles", "60 m Hürden"],
        ["hurdles", "100-metres-hurdles", "100 m Hürden"], ["hurdles", "400-metres-hurdles", "400 m Hürden"],
        ["middlelong", "3000-metres-steeplechase", "3000 m Hindernis"], ["jumps", "high-jump", "Hochsprung"],
        ["jumps", "pole-vault", "Stabhochsprung"], ["jumps", "long-jump", "Weitsprung"], ["jumps", "triple-jump", "Dreisprung"],
        ["throws", "shot-put", "Kugelstoßen"], ["throws", "discus-throw", "Diskuswurf"], ["throws", "hammer-throw", "Hammerwurf"],
        ["throws", "javelin-throw", "Speerwurf"], ["combined-events", "heptathlon", "Siebenkampf"],
        ["combined-events", "pentathlon", "Fünfkampf", "indoor"], ["road-running", "5-kilometres", "5 km"],
        ["road-running", "10-kilometres", "10 km"], ["road-running", "15-kilometres", "15 km"],
        ["road-running", "10-miles-road", "10 Meilen"], ["road-running", "20-kilometres", "20 km"],
        ["road-running", "half-marathon", "Halbmarathon"], ["road-running", "marathon", "Marathon"],
        ["race-walks", "20-kilometres-race-walk", "20 km Gehen"], ["race-walks", "35-kilometres-race-walk", "35 km Gehen"],
        ["race-walks", "half-marathon-race-walk", "Halbmarathon Gehen"], ["race-walks", "marathon-race-walk", "Marathon Gehen"],
    ],
    men: [
        ["sprints", "60-metres", "60 m"], ["sprints", "100-metres", "100 m"], ["sprints", "200-metres", "200 m"],
        ["sprints", "400-metres", "400 m"], ["middlelong", "800-metres", "800 m"], ["middlelong", "1500-metres", "1500 m"],
        ["middlelong", "one-mile", "Meile"], ["middlelong", "3000-metres", "3000 m"], ["middlelong", "5000-metres", "5000 m"],
        ["middlelong", "10000-metres", "10.000 m"], ["hurdles", "60-metres-hurdles", "60 m Hürden"],
        ["hurdles", "110-metres-hurdles", "110 m Hürden"], ["hurdles", "400-metres-hurdles", "400 m Hürden"],
        ["middlelong", "3000-metres-steeplechase", "3000 m Hindernis"], ["jumps", "high-jump", "Hochsprung"],
        ["jumps", "pole-vault", "Stabhochsprung"], ["jumps", "long-jump", "Weitsprung"], ["jumps", "triple-jump", "Dreisprung"],
        ["throws", "shot-put", "Kugelstoßen"], ["throws", "discus-throw", "Diskuswurf"], ["throws", "hammer-throw", "Hammerwurf"],
        ["throws", "javelin-throw", "Speerwurf"], ["combined-events", "decathlon", "Zehnkampf"],
        ["road-running", "5-kilometres", "5 km"], ["road-running", "10-kilometres", "10 km"],
        ["road-running", "15-kilometres", "15 km"], ["road-running", "10-miles-road", "10 Meilen"],
        ["road-running", "20-kilometres", "20 km"],
        ["road-running", "half-marathon", "Halbmarathon"], ["road-running", "marathon", "Marathon"],
        ["race-walks", "20-kilometres-race-walk", "20 km Gehen"], ["race-walks", "35-kilometres-race-walk", "35 km Gehen"],
        ["race-walks", "half-marathon-race-walk", "Halbmarathon Gehen"], ["race-walks", "marathon-race-walk", "Marathon Gehen"],
    ],
};

// Alte Kennung aus EVENTS → [Kürzel in der neuen Adresse, Name im Auswahlmenü der Seite]
export const NEW_EVENTS = {
    "60-metres": ["60m", "60 metres"], "100-metres": ["100m", "100 metres"], "200-metres": ["200m", "200 metres"],
    "400-metres": ["400m", "400 metres"], "800-metres": ["800m", "800 metres"], "1500-metres": ["1500m", "1500 metres"],
    "one-mile": ["mile", "Mile"], "3000-metres": ["3000m", "3000 metres"], "5000-metres": ["5000m", "5000 metres"],
    "10000-metres": ["10k", "10,000 metres"], "60-metres-hurdles": ["60h", "60 metres hurdles"],
    "100-metres-hurdles": ["100h", "100 metres hurdles"], "110-metres-hurdles": ["110h", "110 metres hurdles"],
    "400-metres-hurdles": ["400h", "400 metres hurdles"], "3000-metres-steeplechase": ["3ksc", "3000 metres steeplechase"],
    "high-jump": ["hj", "High jump"], "pole-vault": ["pv", "Pole vault"], "long-jump": ["lj", "Long jump"],
    "triple-jump": ["tj", "Triple jump"], "shot-put": ["sp", "Shot put"], "discus-throw": ["dt", "Discus throw"],
    "hammer-throw": ["ht", "Hammer throw"], "javelin-throw": ["jt", "Javelin throw"], "heptathlon": ["hep", "Heptathlon"],
    "pentathlon": ["pen", "Pentathlon short track"], "decathlon": ["dec", "Decathlon"],
    "5-kilometres": ["5rr", "5 kilometres road"], "10-kilometres": ["10rr", "10 kilometres road"],
    "15-kilometres": ["15rr", "15 kilometres road"], "10-miles-road": ["10mr", "10 miles road"],
    "20-kilometres": ["20rr", "20 kilometres road"], "half-marathon": ["hmar", "Half marathon"], "marathon": ["mar", "Marathon"],
    "20-kilometres-race-walk": ["20kr", "20 kilometres race walk"], "35-kilometres-race-walk": ["35kr", "35 kilometres race walk"],
    "half-marathon-race-walk": ["hmw", "Half marathon Race Walk"], "marathon-race-walk": ["marw", "Marathon Race Walk"],
};

// Nur zum Testen: WA_EVENTS="800-metres,marathon" lädt nur diese Disziplinen
if (process.env.WA_EVENTS) {
    let only = process.env.WA_EVENTS.split(",");
    for (let g of Object.keys(EVENTS)) EVENTS[g] = EVENTS[g].filter(e => only.includes(e[1]));
}

export const MONTHS = { JAN: 0, FEB: 1, MAR: 2, APR: 3, MAY: 4, JUN: 5, JUL: 6, AUG: 7, SEP: 8, OCT: 9, NOV: 10, DEC: 11 };

export function isoDate(date) {
    return date.toISOString().slice(0, 10);
}

export function cleanCell(html) {
    return html
        .replace(/<[^>]+>/g, " ")
        .replace(/&nbsp;/g, " ")
        .replace(/&amp;/g, "&")
        .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(n))
        .replace(/\s+/g, " ")
        .trim();
}

// Länderkürzel aus Text, Bild-Attributen oder Flaggen-Dateinamen
export function natFromHtml(html) {
    let text = cleanCell(html);
    if (/^[A-Z]{3}$/.test(text)) return text;
    let attr = /(?:alt|title|data-[\w-]+)="([A-Z]{3})"/.exec(html);
    if (attr) return attr[1];
    let file = /flags?[^"']*?\/([a-z]{3})\.(?:svg|png|gif|jpe?g|webp)/i.exec(html);
    return file ? file[1].toUpperCase() : "";
}

// "27 SEP 2026" → Date
export function parseDate(text) {
    let m = /(\d{1,2})\s+([A-Z]{3})\s+(\d{4})/i.exec(text || "");
    return m && MONTHS[m[2].toUpperCase()] != null ? new Date(Date.UTC(Number(m[3]), MONTHS[m[2].toUpperCase()], Number(m[1]))) : null;
}

// Toplisten-Tabelle über die Spaltenüberschriften lesen
export function parseTable(html) {
    let table = (html.match(/<table[\s\S]*?<\/table>/gi) || []).find(t => /Competitor/i.test(t));
    if (!table) return { rows: [], headers: [] };
    let headers = (table.match(/<th[\s\S]*?<\/th>/gi) || []).map(h => cleanCell(h).toLowerCase());
    let col = name => headers.findIndex(h => h.startsWith(name));
    let idx = {
        rank: col("rank"), mark: col("mark"), wind: col("wind"), name: col("competitor"),
        nat: col("nat") >= 0 ? col("nat") : col("country") >= 0 ? col("country") : col("dob") >= 0 ? col("dob") + 1 : -1,
        venue: col("venue"), date: col("date"), score: headers.findIndex(h => h.includes("score")),
    };
    let body = (table.match(/<tbody[\s\S]*?<\/tbody>/i) || [table])[0];
    let rows = (body.match(/<tr[\s\S]*?<\/tr>/gi) || []).map(row => {
        let raw = row.match(/<td[\s\S]*?<\/td>/gi) || [];
        let cells = raw.map(cleanCell);
        let get = i => (i >= 0 && i < cells.length ? cells[i] : "");
        if (DEBUG && !parseTable.shown && raw.length > 5) {
            parseTable.shown = true;
            console.log(`Beispiel Nationalität (HTML): ${(raw[idx.nat] || "").replace(/\s+/g, " ").slice(0, 400)}`);
        }
        let nat = idx.nat >= 0 && raw[idx.nat] ? natFromHtml(raw[idx.nat]) : "";
        if (!nat) nat = (cells.find((c, i) => i !== idx.mark && /^[A-Z]{3}$/.test(c)) || "");
        let athlete = /href=["'](\/athletes\/[^"']+)["']/.exec(raw[idx.name] || "");
        return {
            athlete: athlete ? `https://worldathletics.org${athlete[1]}` : "",
            rank: Number(get(idx.rank)) || 0,
            mark: get(idx.mark),
            wind: get(idx.wind),
            name: get(idx.name),
            nat,
            venue: get(idx.venue),
            date: get(idx.date),
            score: Number(get(idx.score).replace(/[^\d.]/g, "")) || 0,
        };
    }).filter(r => r.mark && r.name);
    return { rows, headers };
}

// ---------- Browser ----------

let browserPromise = null;
let userAgent = "";

async function openBrowser() {
    if (!browserPromise) {
        browserPromise = (async () => {
            let browser = await chromium.launch();
            let probe = await browser.newPage();
            userAgent = `${await probe.evaluate(() => navigator.userAgent)} Scriptable-Widget (github.com/Schubidu93/Scriptable)`;
            await probe.close();
            return browser;
        })();
    }
    return browserPromise;
}

export async function closeBrowser() {
    if (browserPromise) await (await browserPromise).close().catch(() => {});
    browserPromise = null;
    context = null;
    pool.length = 0;
}

// Wiederverwendete Browser-Fenster (eins je gleichzeitigem Abruf) – ein neues Fenster je Liste kostet viel Zeit
const pool = [];
let context = null;
async function takePage() {
    let browser = await openBrowser();
    if (pool.length) return pool.pop();
    if (!context) context = await browser.newContext({ userAgent, viewport: { width: 1400, height: 1000 }, locale: "en-US" });
    return context.newPage();
}
function returnPage(page) {
    if (!page.isClosed()) pool.push(page);
}

// Für andere Skripte (Kalender): ein Browser-Fenster leihen und zurückgeben
export { takePage, returnPage };

const sleep = ms => new Promise(r => setTimeout(r, ms));

// Gewählte Werte der Filter-Knöpfe (aria-label → angezeigter Text)
async function filterLabels(page) {
    return page.evaluate(() => Object.fromEntries([...document.querySelectorAll("button[role=combobox][aria-label]")]
        .map(b => [b.getAttribute("aria-label").toLowerCase(), b.innerText.trim()])));
}

// Nach einer Auswahl: kurz warten, bis die Tabelle neu geladen ist (kein Warten auf völlige Netzruhe – das dauert)
async function settle(page) {
    await sleep(500);
    await page.waitForLoadState("networkidle", { timeout: 4000 }).catch(() => {});
    // Erst wenn in der ersten Zeile eine echte Leistung steht (vorher Platzhalter), ist die Tabelle geladen
    await page.waitForFunction(() => {
        let cell = document.querySelector("[role=row][row-index='0'] [role=gridcell][col-id='result']");
        return cell && cell.innerText.replace(/[\s\u200b-\u200d\ufeff]/g, "").length > 0;
    }, null, { timeout: 8000 }).catch(() => {});
}

// Warten, bis ein Filter-Knopf den erwarteten Text zeigt
async function waitForLabel(page, label, text, timeout = 20000) {
    return page.waitForFunction(([l, t]) => {
        let b = document.querySelector(`button[role=combobox][aria-label="${l}"]`);
        return b && b.innerText.trim().toLowerCase() === t.toLowerCase();
    }, [label, text], { timeout }).then(() => true, () => false);
}

// Auswahlmenü per Tastatur öffnen und die passende Option wählen
async function choose(page, label, match, wait = true) {
    let button = page.locator(`button[role=combobox][aria-label="${label}"]`).first();
    if (!(await button.count())) return false;
    await button.focus();
    await page.keyboard.press("Enter");
    let options = page.locator("[role=option]");
    await options.first().waitFor({ timeout: 8000 }).catch(() => {});
    let texts = (await options.allInnerTexts()).map(t => t.trim());
    let i = texts.findIndex(t => match.test(t));
    if (i < 0) {
        await page.keyboard.press("Escape");
        return false;
    }
    await options.nth(i).focus();
    // Die Seite holt die neue Tabelle nach – auf diese Antwort warten, damit nicht die alte Tabelle gelesen wird
    let reloaded = wait ? page.waitForResponse(r => ["fetch", "xhr"].includes(r.request().resourceType()), { timeout: 8000 }).catch(() => null) : null;
    await page.keyboard.press("Enter");
    if (wait) {
        await reloaded;
        await settle(page);
    }
    return true;
}

async function openMoreFilters(page) {
    if (await page.locator("button[role=combobox][aria-label^='Best by']").count()) return;
    let more = page.getByRole("button", { name: /More Filters/i }).first();
    if (!(await more.count())) return;
    await more.focus();
    await page.keyboard.press("Enter");
    await sleep(800);
}

// Bereich aus der alten Abfrage: Welt, Land (Federations) oder Kontinent (Area)
// Zur nächsten Seite blättern (Knopf „Next page“) und warten, bis andere Zeilen in der Tabelle stehen
async function nextPage(page, firstCells) {
    let next = page.locator("button[aria-label='Next page']").first();
    if (!(await next.count()) || await next.isDisabled()) return false;
    let key = c => `${c.position}|${c.athleteName}|${c.result}`;
    let before = key(firstCells || {});
    await next.focus();
    await page.keyboard.press("Enter");
    let changed = await page.waitForFunction(old => {
        let row = document.querySelector("[role=row][row-index='0']");
        if (!row) return false;
        let cells = {};
        for (let c of row.querySelectorAll("[role=gridcell][col-id]")) cells[c.getAttribute("col-id")] = c.innerText.replace(/\s+/g, " ").trim();
        return cells.result && cells.result.replace(/[\s\u200b-\u200d\ufeff]/g, "") && `${cells.position}|${cells.athleteName}|${cells.result}` !== old;
    }, before, { timeout: 15000 }).then(() => true).catch(() => false);
    if (changed) await settle(page);
    return changed;
}

function regionOf(query = "") {
    let params = new URLSearchParams(query);
    let type = params.get("regionType") || "world";
    let region = (params.get("region") || "").toLowerCase();
    if (type === "countries" && region === "ger") return { scope: /^federations$/i, name: /^germany$/i, label: "Germany" };
    if (type === "area" && region.startsWith("eur")) return { scope: /^area$/i, name: /^europe/i, label: "Europe" };
    return null;
}

async function readRows(page) {
    return page.evaluate(() => {
        let seen = new Map();
        for (let row of document.querySelectorAll("[role=row][row-index]")) {
            let index = row.getAttribute("row-index");
            let cells = seen.get(index) || {};
            for (let cell of row.querySelectorAll("[role=gridcell][col-id]")) {
                cells[cell.getAttribute("col-id")] = cell.innerText.replace(/\s+/g, " ").trim();
                let link = cell.querySelector("a[href*='/athletes/']");
                if (link) cells.__athlete = link.getAttribute("href");
            }
            seen.set(index, cells);
        }
        return [...seen.entries()].sort((a, b) => a[0] - b[0]).map(e => e[1]);
    });
}

function toRow(cells) {
    let key = re => Object.keys(cells).find(k => re.test(k));
    let get = re => (key(re) ? cells[key(re)] : "");
    let name = get(/athlete|competitor|name/i);
    let nat = get(/^(nat|nationality|country|countryCode)$/i);
    let tail = /\s([A-Z]{3})(?:\s+\d{4})?$/.exec(name);
    if (!nat && tail) nat = tail[1];
    if (tail) name = name.slice(0, tail.index).trim();
    let href = cells.__athlete || "";
    return {
        athlete: href ? new URL(href, "https://worldathletics.org").href : "",
        rank: Number(get(/^(position|rank)$/i).replace(/\.$/, "")) || 0,
        mark: get(/^(result|mark)$/i),
        wind: get(/^wind$/i),
        name,
        nat,
        venue: get(/venue/i),
        // Die Datumsspalte hat keinen sprechenden Namen – notfalls die Zelle im Format „13 FEB 2026“ nehmen
        date: get(/date/i) || Object.values(cells).find(v => /^\d{1,2} [A-Z]{3} \d{4}$/.test(v)) || "",
        score: Number(get(/score/i).replace(/[^\d.]/g, "")) || 0,
    };
}

// Eine Topliste laden.
//   query:     "regionType=world", "regionType=countries&region=ger" oder "regionType=area&region=europe"
//   from/to:   Zeitraum (Date) – nur auf der All-Time-Seite: dort gibt es die Felder „From“/„To“ (nicht in der Adresse)
//   bestOnly:  nur die beste Leistung je Athlet (sonst „All“)
//   season:    Jahr – Saison-Topliste statt All-Time-Liste
//   page:      Seite (je 50 Zeilen)
//   onPage:    (Zeilen, Seite) => true, wenn auch die nächste Seite gelesen werden soll (höchstens maxPages Seiten)
export async function loadToplist(gender, [group, slug, label], { query, from, to, bestOnly = false, season, page: pageNo = 1, onPage, maxPages = 1 } = {}) {
    let event = NEW_EVENTS[slug];
    if (!event) return { label, status: "unbekannte Disziplin", rows: [] };
    let [code, waLabel] = event;
    let url = `${SITE}${season ? "" : "/all-time"}?${season ? `year=${season}&` : ""}gender=${gender}&discipline=${code}`;
    let page = await takePage();
    let started = Date.now();
    let step = name => DEBUG && console.log(`    ${label} ${name}: ${((Date.now() - started) / 1000).toFixed(1)} s`);
    try {
        let res = await page.goto(url, { waitUntil: "domcontentloaded", timeout: 60000 });
        if (!res || res.status() !== 200) return { label, status: res ? res.status() : "keine Antwort", rows: [] };
        // Die Seite ist fertig, wenn der Disziplin-Knopf die gewünschte Disziplin zeigt und die Tabelle da ist
        // Manche Kürzel führen auf die Hallen-Variante (z. B. „800 metres short track“) – dann im Menü wählen
        if (!(await waitForLabel(page, "Event", waLabel, 12000))) {
            let exact = new RegExp(`^${waLabel.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`, "i");
            await choose(page, "Event", exact);
        }
        await settle(page);
        step("geladen");
        let region = regionOf(query);
        if (region) {
            // Erst den Bereich wählen (ohne auf die Zwischen-Tabelle zu warten), dann das Land bzw. den Kontinent
            if (!(await choose(page, "Area", region.scope, false))) return { label, status: "Bereich nicht wählbar", rows: [] };
            let regionButton = page.locator("button[role=combobox][aria-label='Choose Region']").first();
            await regionButton.waitFor({ timeout: 8000 }).catch(() => {});
            if (!(await regionButton.count()) || !(await choose(page, "Choose Region", region.name))) return { label, status: "Region nicht wählbar", rows: [] };
        }
        if (region) step("Region");
        if (!bestOnly) {
            await openMoreFilters(page);
            await choose(page, "Best by athlete", /^all$/i);
            step("alle Leistungen");
        }
        let range = from && to && !season ? [isoDate(from), isoDate(to)] : null;
        if (range) {
            // Zeitraum in die beiden Datumsfelder schreiben; nach dem zweiten Feld lädt die Seite die gefilterte Liste
            await openMoreFilters(page);
            let inputs = page.locator("input.filter-date-input");
            await inputs.nth(1).waitFor({ timeout: 8000 }).catch(() => {});
            if ((await inputs.count()) < 2) return { label, status: "Zeitraum nicht wählbar", rows: [] };
            await inputs.nth(0).fill(range[0]);
            await sleep(300);
            let reloaded = page.waitForResponse(r => ["fetch", "xhr"].includes(r.request().resourceType()), { timeout: 8000 }).catch(() => null);
            await inputs.nth(1).fill(range[1]);
            await reloaded;
            await settle(page);
            step("Zeitraum");
        }
        if (pageNo > 1) {
            let pager = page.locator(`button[aria-label="Page ${pageNo}"]`).first();
            if (!(await pager.count())) return { label, status: 200, rows: [] };
            await pager.focus();
            await page.keyboard.press("Enter");
            await settle(page);
        }
        // Prüfen, dass wirklich die gewünschte Liste angezeigt wird (unbekannte Kürzel fallen sonst still auf 60 m zurück)
        let shown = await filterLabels(page);
        let problems = [];
        if ((shown.event || "").toLowerCase() !== waLabel.toLowerCase()) problems.push(`Disziplin „${shown.event}“`);
        if (!(shown["gender and category"] || "").toLowerCase().startsWith(gender)) problems.push(`Geschlecht „${shown["gender and category"]}“`);
        if (season && shown.season !== String(season)) problems.push(`Saison „${shown.season}“`);
        if (region && !new RegExp(region.label, "i").test(shown["choose region"] || "")) problems.push(`Region „${shown["choose region"]}“`);
        if (range) {
            let values = await page.locator("input.filter-date-input").evaluateAll(is => is.map(i => i.value));
            if (values[0] !== range[0] || values[1] !== range[1]) problems.push(`Zeitraum „${values.join("–")}“`);
        }
        if (problems.length) return { label, status: `falsche Liste: ${problems.join(", ")}`, rows: [] };

        // Seite für Seite lesen; onPage(Zeilen der Seite) entscheidet, ob die nächste Seite gebraucht wird
        let all = [];
        for (;;) {
            await page.locator("[role=row][row-index]").first().waitFor({ timeout: 8000 }).catch(() => {});
            let cells = await readRows(page);
            if (DEBUG && cells.length > 2 && !loadToplist.shown) {
                loadToplist.shown = true;
                console.log(`Spalten: ${Object.keys(cells[2]).join(" | ")} · Beispiel ${JSON.stringify(cells[2])}`);
            }
            let rows = cells.map(toRow).filter(r => r.mark && r.name).map(r => ({ ...r, event: label }));
            // Sicherheitsnetz: Leistungen außerhalb des Zeitraums heißen, dass der Filter nicht gegriffen hat
            let day = r => parseDate(r.date) && isoDate(parseDate(r.date));
            if (range && rows.some(r => day(r) && (day(r) < range[0] || day(r) > range[1])))
                return { label, status: "falsche Liste: Zeitraum nicht angewendet", rows: [] };
            if (DEBUG) console.log(`  ${gender} ${label}${season ? ` ${season}` : ""}${region ? ` ${region.label}` : ""} S.${pageNo}: ${rows.length} Zeilen`);
            all = all.concat(rows);
            if (!onPage || !rows.length || pageNo >= maxPages || !onPage(rows, pageNo)) break;
            if (!(await nextPage(page, cells[0]))) break;
            pageNo++;
        }
        return { label, status: 200, rows: all, pages: pageNo };
    } catch (e) {
        return { label, status: String(e.message || e).split("\n")[0], rows: [] };
    } finally {
        returnPage(page);
        await sleep(300);  // Pause zwischen den Abrufen
    }
}

// Mehrere Abrufe gleichzeitig, aber begrenzt
export async function mapLimited(items, limit, fn) {
    let results = new Array(items.length);
    let next = 0;
    await Promise.all(Array.from({ length: limit }, async () => {
        while (next < items.length) {
            let i = next++;
            results[i] = await fn(items[i]);
        }
    }));
    return results;
}
