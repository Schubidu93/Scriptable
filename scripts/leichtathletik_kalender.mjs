// Wettkampfkalender: die nächsten großen Wettkämpfe aus dem öffentlichen World-Athletics-Kalender.
// Läuft täglich im Leichtathletik-Workflow und schreibt data/leichtathletik_kalender.json (je 10 Termine).
//   Bahn (Track and Field): weltweit ab Gold Label (OW, DF, GW, GL), in Europa ab Kategorie A,
//                           in Deutschland ab Kategorie B
//   Straße (Road Running):  weltweit ab Gold Label, in Europa ab Kategorie A, in Deutschland ab Kategorie E
// Seit Dezember 2026 lädt die neue WA-Website die Termine erst im Browser – deshalb liest ein unsichtbarer Browser
// die angezeigte Tabelle (Datum, Name, Ort, Sportart). Je Kategorie und Region ein Abruf; Bahn und Straße werden
// anhand der Sportart-Spalte getrennt.

import { writeFile, mkdir } from "node:fs/promises";
import { takePage, returnPage, closeBrowser, MONTHS } from "./wa_toplists.mjs";

const CALENDAR = "https://www.worldathletics.org/en/competitions/calendar-results";
const OUTPUT = "data/leichtathletik_kalender.json";
const COUNT = 10; // mittleres Widget zeigt 5, großes 10
const DAYS_AHEAD = 365;
const GERMANY = "countryCode=GER";
const EUROPE = "areaCode=EUR";

// Kategorie-Kennungen des Kalenders
const CATEGORY_IDS = { OW: 4, DF: 11, GW: 5, GL: 6, A: 1, B: 2, C: 3, D: 9, E: 7 };
// Sportart-Spalte des Kalenders → Bereich im Widget
const DISCIPLINES = { track: /track and field/i, road: /road running/i };

// Höhere Kategorien sind in den weiteren Regionen schon enthalten – je Region nur die zusätzlichen
const QUERIES = {
    track: [
        { region: "", categories: ["OW", "DF", "GW", "GL"] },
        { region: EUROPE, categories: ["A"] },
        { region: GERMANY, categories: ["B"] },
    ],
    road: [
        { region: "", categories: ["OW", "DF", "GW", "GL"] },
        { region: EUROPE, categories: ["A"] },
        { region: GERMANY, categories: ["B", "C", "D", "E"] },
    ],
};

function isoDate(date) {
    return date.toISOString().slice(0, 10);
}

// "11 APR 2027", "08–10 JAN 2027", "23 JUL–08 AUG 2032", "30 DEC 2026–02 JAN 2027" → [Start, Ende] als JJJJ-MM-TT
export function parseRange(text) {
    let parts = text.replace(/\s+/g, " ").trim().split(/\s*[–-]\s*/);
    let end = /(\d{1,2}) ([A-Z]{3}) (\d{4})/i.exec(parts[parts.length - 1]);
    if (!end) return null;
    let iso = (d, m, y) => `${y}-${String(MONTHS[m.toUpperCase()] + 1).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
    let endIso = iso(end[1], end[2], end[3]);
    if (parts.length === 1) return [endIso, endIso];
    let start = /(\d{1,2})(?: ([A-Z]{3}))?(?: (\d{4}))?/i.exec(parts[0]);
    let month = start[2] || end[2];
    let year = start[3] || (MONTHS[month.toUpperCase()] > MONTHS[end[2].toUpperCase()] ? Number(end[3]) - 1 : end[3]);
    return [iso(start[1], month, year), endIso];
}

// Alle kommenden Termine einer Kategorie (und Region) – Bahn und Straße zusammen
async function loadCategory(region, category) {
    let url = `${CALENDAR}?toggle=upcoming&rankingCategoryId=${CATEGORY_IDS[category]}${region ? "&" + region : ""}`;
    let page = await takePage();
    try {
        let res = await page.goto(url, { waitUntil: "domcontentloaded", timeout: 60000 });
        if (!res || res.status() !== 200) throw new Error(`HTTP ${res ? res.status() : "?"}`);
        await page.waitForLoadState("networkidle", { timeout: 15000 }).catch(() => {});
        // Tabelle oder Hinweis „keine Ergebnisse“ abwarten
        await page.waitForFunction(() => document.querySelector("[role=row][row-index] [col-id=competition]")
            || /\b0 results\b|no results/i.test(document.body.innerText), null, { timeout: 15000 }).catch(() => {});
        let rows = await page.evaluate(() => [...document.querySelectorAll("[role=row][row-index]")].map(row => {
            let get = id => (row.querySelector(`[col-id="${id}"]`)?.innerText || "").replace(/\s+/g, " ").trim();
            return { date: get("date"), name: get("competition"), venue: get("venue"), discipline: get("discipline") };
        }));
        return rows.filter(r => r.name && r.date).map(r => {
            let range = parseRange(r.date);
            return range && {
                id: `${range[0]}|${r.name}`,
                name: r.name,
                venue: r.venue,
                discipline: r.discipline,
                category,
                group: null,
                startDate: range[0],
                endDate: range[1],
            };
        }).filter(Boolean);
    } finally {
        returnPage(page);
    }
}

async function main() {
    let today = new Date();
    let until = isoDate(new Date(today.getTime() + DAYS_AHEAD * 86400000));
    let output = { generated: today.toISOString() };
    let failures = 0;
    let loaded = {};  // je Region und Kategorie nur einmal laden (Bahn und Straße stehen auf derselben Seite)

    for (let [discipline, queries] of Object.entries(QUERIES)) {
        let byId = {};
        for (let { region, categories } of queries) {
            for (let category of categories) {
                let key = `${region}|${category}`;
                try {
                    loaded[key] = loaded[key] || await loadCategory(region, category);
                    loaded[key].filter(e => DISCIPLINES[discipline].test(e.discipline)).forEach(e => { byId[e.id] = e; });
                } catch (e) {
                    loaded[key] = [];
                    failures++;
                    console.log(`${discipline} ${category}${region === GERMANY ? " (DE)" : region === EUROPE ? " (EU)" : ""}: ${e.message}`);
                }
            }
        }
        let todayIso = isoDate(today);
        output[discipline] = Object.values(byId)
            .filter(e => e.endDate >= todayIso && e.startDate <= until)
            .map(({ discipline, ...e }) => e)
            .sort((a, b) => a.startDate.localeCompare(b.startDate) || a.name.localeCompare(b.name))
            .slice(0, COUNT);
        console.log(`${discipline}:`);
        output[discipline].forEach(e => console.log(`  ${e.startDate} [${e.category}] ${e.name} – ${e.venue}`));
    }

    if (!output.track.length && !output.road.length) {
        console.log(`::warning::Keine Wettkämpfe gefunden (${failures} Fehler) – Datei bleibt unverändert.`);
        return;
    }
    await mkdir("data", { recursive: true });
    await writeFile(OUTPUT, JSON.stringify(output, null, 2) + "\n");
    console.log(`Geschrieben: ${OUTPUT}`);
}

main().finally(closeBrowser);
