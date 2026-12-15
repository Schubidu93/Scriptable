// Straßenlauf: die 3 schnellsten Zeiten der letzten 90 Tage über Marathon, Halbmarathon und 10 km –
// Frauen und Männer, weltweit und nur Deutschland. Läuft im Leichtathletik-Workflow und schreibt data/strasse.json.
// Das Widget Marathon_GER.js liest nur diese Datei.
//
// Quelle: World-Athletics-Saison-Toplisten (unsichtbarer Browser, siehe wa_toplists.mjs). Die Listen sind nach Zeit
// sortiert – es wird geblättert, bis 3 Zeiten aus dem Zeitraum gefunden sind (oder die Liste zu Ende ist).
// Reicht der Zeitraum ins Vorjahr (Januar bis März), werden beide Saisons gelesen.

import { writeFile, mkdir, readFile } from "node:fs/promises";
import { CONCURRENCY, isoDate, parseDate, loadToplist, mapLimited, closeBrowser } from "./wa_toplists.mjs";

const OUTPUT = "data/strasse.json";
const DAYS = 90;
const COUNT = 3;
const MAX_PAGES = 30;
const DISTANCES = {
    marathon: ["road-running", "marathon", "Marathon"],
    halbmarathon: ["road-running", "half-marathon", "Halbmarathon"],
    "10km": ["road-running", "10-kilometres", "10 km"],
};
const REGIONS = { deutschland: "regionType=countries&region=ger", welt: "regionType=world" };

// "2:05:46" → Sekunden
function markSeconds(mark) {
    let parts = String(mark).replace(/[^\d:.]/g, "").split(":").map(Number);
    return parts.some(isNaN) ? Infinity : parts.reduce((sum, n) => sum * 60 + n, 0);
}

function bestInWindow(rows, from) {
    let seen = new Set();
    return rows
        .filter(r => { let d = parseDate(r.date); return d && d >= from; })
        .sort((a, b) => markSeconds(a.mark) - markSeconds(b.mark))
        .filter(r => {
            let key = `${r.name}|${r.date}|${r.mark}`;
            if (seen.has(key)) return false;
            seen.add(key);
            return true;
        })
        .slice(0, COUNT)
        .map(({ mark, name, nat, venue, date, athlete }) => ({
            mark: mark.replace(/(\s+=?[A-Z]{2,3})+$/, ""),  // Rekord-Kürzel („58:06 AR“) weglassen
            name, nat, venue, date, athlete,
        }));
}

async function main() {
    let today = new Date();
    let from = new Date(today.getTime() - DAYS * 86400000);
    from.setUTCHours(0, 0, 0, 0);
    let years = [...new Set([from.getUTCFullYear(), today.getUTCFullYear()])];

    let jobs = [];
    for (let distance of Object.keys(DISTANCES))
        for (let region of Object.keys(REGIONS))
            for (let gender of ["women", "men"]) jobs.push({ distance, region, gender });

    let failed = [];
    await mapLimited(jobs, CONCURRENCY, async job => {
        let rows = [];
        let ok = false;
        for (let year of years) {
            let found = () => rows.filter(r => { let d = parseDate(r.date); return d && d >= from; }).length;
            let r = await loadToplist(job.gender, DISTANCES[job.distance], {
                query: REGIONS[job.region], season: year, maxPages: MAX_PAGES,
                // Liste ist nach Zeit sortiert: sobald 3 Zeiten im Zeitraum stehen, kommt tiefer nichts Schnelleres
                onPage: page => { rows = rows.concat(page); return found() < COUNT; },
            });
            if (r.status === 200) ok = true;
            else failed.push(`${job.distance} ${job.region} ${job.gender} ${year}: ${r.status}`);
        }
        job.entries = ok ? bestInWindow(rows, from) : null;
        console.log(`${job.distance} ${job.region} ${job.gender}: ${job.entries ? job.entries.map(e => `${e.mark} ${e.name}`).join(", ") || "keine" : "Fehler"}`);
    });
    failed.forEach(f => console.log(`  Fehler ${f}`));

    // Bisherigen Stand behalten, wo der Abruf scheiterte
    let old = {};
    try { old = JSON.parse(await readFile(OUTPUT, "utf8")).lists || {}; } catch (e) { }
    let lists = {};
    for (let job of jobs) {
        let key = `${job.distance}|${job.region}|${job.gender}`;
        lists[key] = job.entries ?? old[key] ?? null;
    }
    if (jobs.every(j => j.entries == null)) {
        console.error("Keine Liste geladen – Datei bleibt unverändert.");
        process.exitCode = 1;
        return;
    }
    await mkdir("data", { recursive: true });
    await writeFile(OUTPUT, JSON.stringify({ generated: today.toISOString(), days: DAYS, from: isoDate(from), lists }, null, 2) + "\n");
    console.log(`Geschrieben: ${OUTPUT}`);
}

main().finally(closeBrowser);
