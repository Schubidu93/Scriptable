// ClubElo-Rangliste: aktuelle Top 30 weltweit, Top 20 in Deutschland, der Lieblingsverein
// und jeweils der Stand vor einem Monat (Rang und Elo-Punkte).
// Läuft alle 6 Stunden per GitHub Actions und schreibt data/clubelo.json.
// Quelle ist die Seite clubelo.com/Ranking (die Programmier-Schnittstelle api.clubelo.com
// ist von GitHub aus nicht erreichbar). Der Stand vor 30 Tagen kommt aus den Elo-Verläufen
// auf den Vereinsseiten der aktuell besten Vereine.
// Ist ClubElo nicht erreichbar, bleibt die alte Datei stehen und der Lauf schlägt sichtbar fehl.

import { writeFile, mkdir } from "node:fs/promises";

const SITE = "https://clubelo.com";
const OUTPUT = "data/clubelo.json";
const TOP = 30;
const HISTORY_CLUBS = 50;  // so viele Vereine werden für den Rang vor 30 Tagen verglichen (mehr als angezeigt)
const COMPARE_DAYS = 30;
const FAVORITE = "Bayern München";  // wird im Widget immer gezeigt und hervorgehoben
const HEADERS = { "User-Agent": "Scriptable-ClubElo-Widget/1.0 (github.com/Schubidu93/Scriptable)" };

const sleep = ms => new Promise(r => setTimeout(r, ms));

function isoDate(date) {
    return date.toISOString().slice(0, 10);
}

async function page(path, tries = 3) {
    for (let attempt = 1; ; attempt++) {
        try {
            let res = await fetch(SITE + path, { headers: HEADERS, signal: AbortSignal.timeout(25000) });
            if (res.status !== 200) throw new Error(`HTTP ${res.status}`);
            return await res.text();
        } catch (e) {
            console.log(`ClubElo ${path}: ${e.message}`);
            if (attempt >= tries) return null;
            await sleep(3000 * attempt);
        }
    }
}

// Tabellenzeilen der Rangliste: Flagge (alt = Länderkürzel), Rang, Link zur Vereinsseite, Name, Elo.
function parseRanking(html) {
    let clubs = [];
    let row = /alt="([A-Z]{3})"[^>]*><\/a>\s*(?:<span[^>]*>)?\s*<small>\s*(\d+)\s*<\/small>\s*(?:<\/span>)?\s*<a href="(\/[^"]+)">([^<]+)<span[^>]*><\/span><\/a><\/td>',\s*'(\d+)'/g;
    let seen = new Set();
    for (let m of html.matchAll(row)) {
        let path = m[3];
        if (seen.has(path)) continue;
        seen.add(path);
        clubs.push({ country: m[1], path, club: m[4].trim(), elo: Number(m[5]) });
    }
    clubs.sort((a, b) => b.elo - a.elo);
    clubs.forEach((c, i) => { c.rank = i + 1; });
    return clubs;
}

// Elo-Verlauf einer Vereinsseite: [{ date: "JJJJ-MM-TT", elo }] aufsteigend.
function parseHistory(html) {
    let points = [];
    for (let m of html.matchAll(/\{[^{}]*"Date"\s*:\s*"(\d{4}-\d{2}-\d{2})[^{}]*\}/g)) {
        let elo = m[0].match(/"Elo"\s*:\s*(-?\d+(?:\.\d+)?)/);
        if (elo) points.push({ date: m[1], elo: Number(elo[1]) });
    }
    points.sort((a, b) => a.date.localeCompare(b.date));
    return points;
}

function eloAt(points, date) {
    let value = null;
    for (let p of points) {
        if (p.date > date) break;
        value = p.elo;
    }
    return value;
}

async function main() {
    let today = new Date();
    let compareDate = isoDate(new Date(today.getTime() - COMPARE_DAYS * 86400000));

    let html = await page("/Ranking");
    let ranking = html ? parseRanking(html) : [];
    if (ranking.length < TOP) {
        console.log(`::error::ClubElo-Rangliste nicht lesbar (${ranking.length} Vereine) – Datei bleibt unverändert.`);
        process.exitCode = 1;
        return;
    }

    // Elo vor 30 Tagen aus den Vereinsseiten (jede Seite nur einmal laden)
    async function loadPrev(c) {
        if ("prevExact" in c) return;
        let clubHtml = await page(c.path, 2);
        let points = clubHtml ? parseHistory(clubHtml) : [];
        c.prevExact = eloAt(points, compareDate);  // ungerundet, damit Gleichstände sauber aufgelöst werden
        c.prevElo = c.prevExact == null ? null : Math.round(c.prevExact);
        console.log(`${c.club}: ${points.length} Verlaufspunkte, Elo am ${compareDate}: ${c.prevElo ?? "–"}`);
        await sleep(500);
    }
    // Rang vor 30 Tagen innerhalb einer Gruppe (mehr Vereine als angezeigt, damit die Ränge stimmen)
    async function ranked(group, key) {
        for (let c of group) await loadPrev(c);
        let withPrev = group.filter(c => c.prevElo != null).sort((a, b) => b.prevExact - a.prevExact);
        withPrev.forEach((c, i) => { c[key] = i + 1; });
        return withPrev.length >= group.length * 0.8 ? withPrev : null;
    }
    let out = (c, rank, prevRank, extra = {}) => ({
        rank, club: c.club, country: c.country, elo: c.elo,
        prevRank: prevRank ?? null, prevElo: c.prevElo ?? null, path: c.path, ...extra,
    });

    // Welt: Top 30 (Vergleich unter den Top 50)
    let world = await ranked(ranking.slice(0, HISTORY_CLUBS), "prevRank");
    let clubs = ranking.slice(0, TOP).map(c => out(c, c.rank, world ? c.prevRank : null));
    clubs.forEach(c => console.log(`${c.rank}. ${c.club} (${c.country}) ${c.elo} · vor ${COMPARE_DAYS} Tagen: ${c.prevRank ?? "–"}. / ${c.prevElo ?? "–"}`));

    // Deutschland: Top 20 (Vergleich unter den besten 30 deutschen Vereinen)
    let germanAll = ranking.filter(c => c.country === "GER");
    germanAll.forEach((c, i) => { c.gerRank = i + 1; });
    let german = await ranked(germanAll.slice(0, 30), "prevGerRank");
    let germany = germanAll.slice(0, 20).map(c => out(c, c.gerRank, german ? c.prevGerRank : null, { worldRank: c.rank }));
    germany.forEach(c => console.log(`GER ${c.rank}. ${c.club} ${c.elo} · vor ${COMPARE_DAYS} Tagen: ${c.prevRank ?? "–"}.`));

    // Lieblingsverein: immer mit Weltrang, auch außerhalb der Top 30
    let fav = ranking.find(c => c.club === FAVORITE);
    if (fav) await loadPrev(fav);
    let favorite = fav ? out(fav, fav.rank, world && fav.prevRank ? fav.prevRank : null) : null;

    await mkdir("data", { recursive: true });
    await writeFile(OUTPUT, JSON.stringify({
        generated: today.toISOString(),
        date: isoDate(today),
        compareDate: world ? compareDate : null,
        clubs,
        favorite,
        germany,
        // Vergleichsgruppen vor 30 Tagen – das Widget nutzt sie, wenn es in der App direkt lädt
        previous: (world || []).map(c => ({ club: c.club, rank: c.prevRank, elo: c.prevElo })),
        previousGermany: (german || []).map(c => ({ club: c.club, rank: c.prevGerRank, elo: c.prevElo })),
    }, null, 2) + "\n");
    console.log(`Geschrieben: ${OUTPUT}`);
}

main();
