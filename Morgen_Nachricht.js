// Morgen-Nachricht – liefert der Kurzbefehle-Automation die Werte für die Guten-Morgen-Nachricht (Skriptname in Scriptable: "parkrun"):
// letzter parkrun und Tage seitdem für bis zu mehrere parkrunner, der nächste parkrun zum Standort und ein täglicher Fakt.
// Der Fakt ist montags und donnerstags ein markanter Berg, dienstags der Reihe nach Brauerei, Stadion, Burg/Schloss, See,
// Sehenswürdigkeit, Laufbahn (die erste Kategorie mit etwas Neuem), freitags der nächste parkrun, sonst zufällig: Brauerei, Stadion,
// Laufbahn, Sehenswürdigkeit, Burg/Schloss, See, Aussichtspunkt oder etwas aus Wikipedia zu einem Ort in der Nähe.
// Nie dieselbe Kategorie wie am Vortag, Neues hat Vorrang, ein Ziel kommt frühestens nach 30 Tagen wieder,
// und die Formulierung wechselt reihum (jede Kategorie hat mehrere Textvorlagen).
// Die parkrun-IDs werden beim ersten Start in der App abgefragt und nur in der Keychain dieses iPhones gespeichert
// (nicht im Skript, nicht auf GitHub). Kein Menü zum Ändern, damit die Automation nie anhält.
// Optional: Liegt in der Keychain ein Claude-API-Schlüssel unter "anthropic_key", formuliert Claude den Fakt jeden Tag neu.
// Quellen: parkrun (Ergebnisseiten, images.parkrun.com/events.json), OpenStreetMap (Overpass-API), Wikipedia.
//
// Ausgabe an Kurzbefehle (Wörterbuch):
//   lastParkrun, daysSince          – erster parkrunner
//   lastParkrun2, daysSince2, ...   – weitere parkrunner (2, 3, ...)
//   ort, nearestParkrun, nearestDistanceKm, nearestUrl
//   dailyFact (fertiger Satz), dailyFactCategory
//   error (nur wenn etwas schiefging)

// ---------- Einstellungen ----------

const IDS_KEY = "morgen_parkrun_ids";
const CLAUDE_KEY = "anthropic_key";
const CLAUDE_MODEL = "claude-haiku-5-5";
const EVENTS_URL = "https://images.parkrun.com/events.json";
const EVENTS_CACHE_DAYS = 7;
const FACT_RADIUS_KM = 30; // Umkreis in km (Stadien 40, siehe OSM_CATEGORIES)
const REPEAT_AFTER_DAYS = 30; // ein Fakt darf frühestens nach so vielen Tagen wiederkommen
// Zum Testen eine Kategorie erzwingen: "berg", "brauerei", "stadion", "laufbahn", "sehenswuerdigkeit", "burg", "see",
// "aussicht", "geschichte" oder "parkrun"
const FORCE_CATEGORY = null;

// Mehrere Overpass-Server, der zuverlässigste zuerst. Der Hauptserver ist morgens oft ausgelastet (HTTP 502/Timeout),
// mail.ru antwortet mal, mal nicht, private.coffee und kumi.systems hatten im Dezember 2026 keine Datenbank
// ("open64 ... osm3s_osm_base"). openstreetmap.fr antwortete im Test immer in unter einer Sekunde.
const OVERPASS = ["https://overpass.openstreetmap.fr/api/interpreter", "https://overpass-api.de/api/interpreter",
    "https://maps.mail.ru/osm/tools/overpass/api/interpreter", "https://overpass.private.coffee/api/interpreter",
    "https://overpass.kumi.systems/api/interpreter"];
const UA = "Scriptable-Morgen-Nachricht";
const DAY = 86400000;

const fm = FileManager.local();
const eventsPath = fm.joinPath(fm.cacheDirectory(), "morgen-parkrun-events.json");
const historyPath = fm.joinPath(fm.documentsDirectory(), "morgen-fakten-verlauf.json");

const output = {};
const errors = [];

// ---------- Hilfsfunktionen ----------

const sleep = ms => new Promise(resolve => Timer.schedule(ms, false, resolve));
const pad = n => String(n).padStart(2, "0");
const isoDate = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const fmtKm = km => String(Math.round(km * 10) / 10).replace(".", ",");
const randomItem = arr => arr[Math.floor(Math.random() * arr.length)];

function shuffle(arr) {
    let a = arr.slice();
    for (let i = a.length - 1; i > 0; i--) {
        let j = Math.floor(Math.random() * (i + 1));
        [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
}

function todayLocal() {
    let now = new Date();
    return new Date(now.getFullYear(), now.getMonth(), now.getDate());
}

function shorten(text, max) {
    if (text.length <= max) return text;
    let cut = text.lastIndexOf(". ", max);
    return cut > 80 ? text.slice(0, cut + 1) : text.slice(0, max) + "…";
}

function distanceKm(lat1, lon1, lat2, lon2) {
    let toRad = x => x * Math.PI / 180;
    let dLat = toRad(lat2 - lat1), dLon = toRad(lon2 - lon1);
    let a = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
    return 6371 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

async function getJSON(url) {
    let req = new Request(url);
    req.headers = { "User-Agent": UA };
    req.timeoutInterval = 20;
    return await req.loadJSON();
}

// Seite in einem unsichtbaren Browser öffnen (parkrun blockt einfache Abrufe mit einer Bot-Prüfung)
async function loadViaWebView(url, isReady) {
    let wv = new WebView();
    await wv.loadURL(url);
    let text = "";
    for (let i = 0; i < 15; i++) {
        try {
            text = await wv.evaluateJavaScript("document.body ? document.body.innerText : ''");
        } catch (e) {
            text = "";
        }
        if (isReady(text)) break;
        await sleep(1000);
    }
    return text;
}

// ---------- parkrun-IDs (nur Keychain) ----------

function parkrunIds() {
    if (!Keychain.contains(IDS_KEY)) return [];
    return Keychain.get(IDS_KEY).split(",").map(s => s.trim()).filter(Boolean);
}

async function askIds() {
    let alert = new Alert();
    alert.title = "parkrun-IDs";
    alert.message = "Nummern vom parkrun-Barcode, mit Komma getrennt (z. B. A1234567, A7654321). " +
        "Die erste gehört zu daysSince, die zweite zu daysSince2 usw. Sie werden nur in der Keychain dieses iPhones gespeichert.";
    alert.addTextField("A1234567, A7654321", parkrunIds().map(id => `A${id}`).join(", "));
    alert.addAction("Speichern");
    alert.addCancelAction("Abbrechen");
    if ((await alert.present()) !== 0) return;
    let ids = alert.textFieldValue(0).split(/[,;\s]+/).map(s => s.replace(/^a/i, "").replace(/\D/g, "")).filter(Boolean);
    if (ids.length) Keychain.set(IDS_KEY, ids.join(","));
}

// ---------- Letzter parkrun ----------

async function lastParkrun(id) {
    let url = `https://www.parkrun.com.de/parkrunner/${id}/all/`;
    let text = await loadViaWebView(url, t => /\d{2}[\/.]\d{2}[\/.]\d{4}/.test(t));
    let matches = [...text.matchAll(/\b(\d{2})[\/.](\d{2})[\/.](\d{4})\b/g)];
    if (!matches.length) throw new Error("keine Daten auf der Ergebnisseite");
    let today = todayLocal();
    let last = matches
        .map(m => new Date(Number(m[3]), Number(m[2]) - 1, Number(m[1])))
        .filter(d => d <= today)
        .sort((a, b) => b - a)[0];
    return { lastParkrun: isoDate(last), daysSince: Math.round((today - last) / DAY) };
}

// ---------- Standort und nächster parkrun ----------

async function position() {
    // Optional: Kurzbefehle kann "Breite,Länge" als Text übergeben
    let input = (args.plainTexts && args.plainTexts[0]) || args.shortcutParameter;
    if (typeof input === "string") {
        let m = input.match(/(-?\d+(?:\.\d+)?)\s*[,;]\s*(-?\d+(?:\.\d+)?)/);
        if (m) return { latitude: Number(m[1]), longitude: Number(m[2]) };
    }
    Location.setAccuracyToHundredMeters();
    return await Location.current();
}

async function parkrunEvents() {
    if (fm.fileExists(eventsPath) && Date.now() - fm.modificationDate(eventsPath) < EVENTS_CACHE_DAYS * DAY) {
        return JSON.parse(fm.readString(eventsPath));
    }
    let json;
    try {
        json = await new Request(EVENTS_URL).loadJSON();
    } catch (e) {
        let text = await loadViaWebView(EVENTS_URL, t => t.trim().startsWith("{") && t.trim().endsWith("}"));
        json = JSON.parse(text);
    }
    fm.writeString(eventsPath, JSON.stringify(json));
    return json;
}

async function nearestParkrun(pos) {
    let data = await parkrunEvents();
    let best = null;
    for (let f of data.events.features) {
        if (f.properties.seriesid !== 1) continue; // nur 5 km, keine junior parkruns
        let [lon, lat] = f.geometry.coordinates;
        let d = distanceKm(pos.latitude, pos.longitude, lat, lon);
        if (!best || d < best.d) best = { f, d };
    }
    let p = best.f.properties;
    let country = data.countries && data.countries[String(p.countrycode)];
    return {
        name: p.EventLongName || p.EventShortName || p.eventname,
        km: Math.round(best.d * 10) / 10,
        url: country && country.url ? `https://${country.url}/${p.eventname}/` : null
    };
}

// ---------- Täglicher Fakt: Verlauf ----------

// Liste von { key, cat, tpl, date }; Einträge älter als REPEAT_AFTER_DAYS fallen weg.
// key: das Ziel (kommt frühestens nach 30 Tagen wieder), cat: Kategorie (nie zwei Tage hintereinander dieselbe),
// tpl: Nummer der Textvorlage (reihum, damit die Formulierung jedes Mal anders ist)
let HISTORY = [];
function loadHistory() {
    let history = [];
    try {
        if (fm.fileExists(historyPath)) history = JSON.parse(fm.readString(historyPath));
    } catch (e) {
        history = [];
    }
    let minDate = Date.now() - REPEAT_AFTER_DAYS * DAY;
    HISTORY = history.filter(x => x && (x.key || x.cat) && x.date >= minDate)
        .map(x => ({ ...x, cat: x.cat || (x.key ? x.key.split(":")[0] : null) }));
    return HISTORY;
}

// Kategorie des letzten Fakts vor heute (bei mehreren Läufen am selben Tag zählt der Vortag)
function yesterdaysCategory() {
    let today = isoDate(new Date());
    let earlier = HISTORY.filter(x => x.cat && isoDate(new Date(x.date)) < today).sort((a, b) => b.date - a.date);
    return earlier.length ? earlier[0].cat : null;
}

// Textvorlage einer Kategorie: eine, die am längsten nicht dran war (unbenutzte zuerst, sonst zufällig unter ihnen)
function pickTemplate(cat, count) {
    let last = {};
    for (let x of HISTORY) if (x.cat === cat && x.tpl != null && x.tpl < count) last[x.tpl] = Math.max(last[x.tpl] || 0, x.date);
    let never = [...Array(count).keys()].filter(i => !(i in last));
    if (never.length) return randomItem(never);
    let oldest = Math.min(...Object.values(last));
    return Number(Object.keys(last).find(i => last[i] === oldest));
}

function saveHistory(history) {
    fm.writeString(historyPath, JSON.stringify(history));
}

// ---------- Täglicher Fakt: OpenStreetMap ----------

const byDist = (a, b) => a.dist - b.dist;
const eleOf = e => Math.round(parseFloat(e.tags.ele));

const OSM_CATEGORIES = {
    berg: {
        match: t => t.natural === "peak" && t.name && t.ele,
        query: `node(AROUND)[natural=peak][name][ele];`,
        // Nicht einfach die höchsten Gipfel im Umkreis (rund um München wären das Hügel wie der Höllberg, 90 m vom
        // nächsthöheren Punkt), sondern die markantesten: Dominanz = Entfernung zum nächsthöheren Gipfel.
        // Gesucht wird bis 60 km, geladen bis 75 km, damit die Dominanz am Rand nicht zu groß ausfällt.
        radiusKm: 60,
        fetchKm: 75,
        cacheVersion: 2,
        prepare: items => {
            // Höchste zuerst; für jeden Gipfel nur die höheren davor prüfen (vereinfachte Entfernung, reicht hier)
            let peaks = items.filter(e => !isNaN(parseFloat(e.tags.ele)))
                .map(e => ({ e, ele: parseFloat(e.tags.ele), y: e.lat * 110.57, x: e.lon * 111.32 * Math.cos(e.lat * Math.PI / 180) }))
                .sort((a, b) => b.ele - a.ele);
            for (let i = 0; i < peaks.length; i++) {
                let p = peaks[i], best = Infinity;
                for (let j = 0; j < i; j++) {
                    let q = peaks[j];
                    if (q.ele <= p.ele) continue;
                    let d = (q.x - p.x) ** 2 + (q.y - p.y) ** 2;
                    if (d < best) best = d;
                }
                // Kein höherer Gipfel in den Daten: nur bis zum Rand der geladenen Fläche gesichert
                p.e.iso = Math.min(Math.sqrt(best), Math.max(1, 75 - p.e.dist));
            }
        },
        filter: e => !isNaN(parseFloat(e.tags.ele)) && e.iso >= MIN_DOMINANCE_KM,
        // Markanteste zuerst: Dominanz und Höhe zusammen, sonst gewinnen im Flachland Kuppen, die nur weit und breit
        // allein stehen (Taxberg, 558 m), vor echten Bergen (Benediktenwand, 1800 m)
        sort: (a, b) => Math.sqrt(b.iso) * parseFloat(b.tags.ele) - Math.sqrt(a.iso) * parseFloat(a.tags.ele),
        pool: 6,
        nearPlace: true, // „Höllberg bei Gauting“ – Gipfelnamen allein sagen oft nicht, wo das ist
        texts: [
            e => `⛰️ Markanter Berg in meiner Nähe: ${e.name} mit ${eleOf(e)} m, ${fmtKm(e.dist)} km von mir entfernt.` + dominanceText(e),
            e => `🏔️ Lust auf Höhenmeter? ${e.name} ist ${eleOf(e)} m hoch und ${fmtKm(e.dist)} km von mir entfernt.` + dominanceText(e),
            e => `🥾 Gipfel-Tipp: ${e.name} (${eleOf(e)} m), ${fmtKm(e.dist)} km von mir.` + climbText(e),
            e => `⛰️ ${e.name} ragt ${eleOf(e)} m in den Himmel und liegt ${fmtKm(e.dist)} km von mir entfernt.` + climbText(e),
            e => `🏔️ Berg des Tages: ${e.name}, ${eleOf(e)} m hoch, ${fmtKm(e.dist)} km von mir.` + compareText(e),
            e => `🧗 Gipfelglück wartet: ${e.name} (${eleOf(e)} m) liegt ${fmtKm(e.dist)} km von mir entfernt.` + climbText(e),
            e => `🏔️ Hoch hinaus: Bis ${e.name} mit ${eleOf(e)} m sind es von mir ${fmtKm(e.dist)} km.` + dominanceText(e)
        ]
    },
    brauerei: {
        match: t => t.name && (t.craft === "brewery" || t.microbrewery === "yes" || t.industrial === "brewery"),
        query: `nwr(AROUND)[craft=brewery][name];nwr(AROUND)[microbrewery=yes][name];nwr(AROUND)[industrial=brewery][name];`,
        sort: byDist,
        nearPlace: true,
        // Gasthof mit Brauerei-Eintrag (ob dort noch gebraut wird, ist nicht sicher): nur "Brauereigasthof", nicht "braut"
        prepare: items => items.forEach(e => { e.gasthof = !!e.tags.amenity && !e.tags.craft && !e.tags.industrial; }),
        texts: [
            e => `🍺 Nach dem Laufen ein Bier? ${e.nearest ? (e.gasthof ? "Der nächste Brauereigasthof bei mir ist" : "Die nächste Brauerei bei mir ist")
                : (e.gasthof ? "Ein schöner Brauereigasthof in meiner Nähe ist" : "Eine Brauerei in meiner Nähe ist")} ${e.name}, ${fmtKm(e.dist)} km entfernt.`,
            e => `🍻 ${e.gasthof ? "Brauereigasthof" : "Brauerei"}-Tipp: ${e.name} liegt ${fmtKm(e.dist)} km von mir entfernt. Prost!`,
            e => e.gasthof ? `🍺 Iso-Getränk mal anders: Der Brauereigasthof ${e.name} liegt ${fmtKm(e.dist)} km von mir entfernt.`
                : `🍺 Iso-Getränk mal anders: ${e.name} braut nur ${fmtKm(e.dist)} km von mir entfernt.`,
            e => `🍻 Für die Regeneration danach: ${e.name}, ${fmtKm(e.dist)} km von mir. Zum Wohl!`,
            e => `🍺 Bierkultur vor der Haustür: Bis zu ${e.name} sind es von mir aus nur ${fmtKm(e.dist)} km.`,
            e => `🍻 Kohlenhydrate in flüssiger Form gibt's bei ${e.name}, ${fmtKm(e.dist)} km von mir entfernt.`
        ]
    },
    stadion: {
        radiusKm: 40,
        match: t => t.name && t.leisure === "stadium",
        query: `nwr(AROUND)[leisure=stadium][name];`,
        sort: byDist,
        texts: [
            e => `🏟️ Stadion-Check: ${e.nearest ? "Das nächste Stadion bei mir ist" : "Ein Stadion in meiner Nähe ist"} ${e.name}, ${fmtKm(e.dist)} km entfernt.` + capacityText(e),
            e => `⚽ Lust auf Flutlicht? ${e.name} liegt ${fmtKm(e.dist)} km von mir entfernt.` + capacityText(e),
            e => `🏟️ Groundhopping-Tipp: ${e.name}, nur ${fmtKm(e.dist)} km von mir.` + capacityText(e),
            e => `📣 Hier wird gejubelt: ${e.name} liegt ${fmtKm(e.dist)} km von mir entfernt.` + capacityText(e),
            e => `🏟️ Wer hier wohl spielt? ${e.name} ist ${fmtKm(e.dist)} km von mir entfernt.` + capacityText(e),
            e => `⚽ Arena in der Nähe: Bis ${e.name} sind es von mir ${fmtKm(e.dist)} km.` + capacityText(e)
        ]
    },
    laufbahn: {
        // Laufbahnen haben oft keinen Namen: dann der Name des Sportplatzes drumherum oder "eine Laufbahn"
        match: t => t.leisure === "track" && /athletics|running/.test(t.sport || ""),
        // Nur Rundbahnen ab 200 m: gerade Sprintbahnen (Schulhof) taugen nicht für 10 × 400 m
        query: `nwr(AROUND)[leisure=track][sport~"athletics|running"];`,
        out: "geom", // volle Ausgabe: Rundbahnen sind oft Multipolygone, deren Teile sonst fehlen
        combine: trackSites,
        filter: e => e.lap >= 190 && e.width >= 8,
        cacheVersion: 3,
        unnamedOk: true,
        nameOf: e => e.tags.name || null,
        sort: byDist,
        pool: 3,
        texts: [
            e => `🏃 Intervalle gefällig? ${e.nearest ? "Die nächste Laufbahn bei mir ist" : "Eine Laufbahn in meiner Nähe ist"} ${e.name ? e.name + ", " : "nur "}${fmtKm(e.dist)} km entfernt.`,
            e => `⏱️ Tartanbahn-Alarm: ${e.name ? e.name : "Eine 400-m-Bahn"} liegt ${fmtKm(e.dist)} km von mir entfernt.`,
            e => `🏃 Runden drehen auf Tartan: ${e.name || (e.nearest ? "Die nächste Laufbahn" : "Eine Laufbahn")} ist ${fmtKm(e.dist)} km von mir entfernt.`,
            e => `⏱️ 400 Meter Wahrheit: ${e.name ? e.name + " liegt" : "Eine Laufbahn liegt"} nur ${fmtKm(e.dist)} km von mir.`,
            e => `🏃 Bahntraining-Tipp: ${e.name ? e.name + ", " : ""}${fmtKm(e.dist)} km von mir – perfekt für 10 × 400 m.`,
            e => `⏱️ Wer knackt hier die Bestzeit? ${e.name || "Eine Laufbahn"} wartet ${fmtKm(e.dist)} km von mir entfernt.`
        ]
    },
    sehenswuerdigkeit: {
        match: t => t.name && (t.tourism === "attraction" || t.tourism === "museum" || t.historic === "monastery"),
        query: `nwr(AROUND)[tourism=attraction][name];nwr(AROUND)[tourism=museum][name];nwr(AROUND)[historic=monastery][name];`,
        sort: byDist,
        pool: 8,
        texts: [
            e => `📸 Sehenswürdigkeit des Tages: ${e.name}, ${fmtKm(e.dist)} km von mir entfernt.`,
            e => `🗺️ Ausflugs-Tipp: ${e.name} ist nur ${fmtKm(e.dist)} km von mir entfernt.`,
            e => `📸 Fotomotiv gesucht? ${e.name} liegt ${fmtKm(e.dist)} km von mir entfernt.`,
            e => `🧭 Kleiner Abstecher gefällig: ${e.name}, nur ${fmtKm(e.dist)} km von mir.`,
            e => `🗺️ Kulturprogramm nach dem Lauf: ${e.name} ist ${fmtKm(e.dist)} km von mir entfernt.`,
            e => `📸 Das sollte man gesehen haben: ${e.name}, ${fmtKm(e.dist)} km von mir entfernt.`
        ]
    },
    burg: {
        match: t => t.name && t.historic === "castle",
        query: `nwr(AROUND)[historic=castle][name];`,
        sort: byDist,
        texts: [
            e => `🏰 Ritter-Alarm! ${e.name} liegt nur ${fmtKm(e.dist)} km von mir entfernt.`,
            e => `🏰 Burgen- und Schlösser-Tipp: ${e.name}, ${fmtKm(e.dist)} km von mir entfernt.`,
            e => `👑 Hier wurde früher regiert: ${e.name}, ${fmtKm(e.dist)} km von mir.`,
            e => `🏰 Mittelalter-Feeling gefällig? ${e.name} ist ${fmtKm(e.dist)} km von mir entfernt.`,
            e => `🛡️ Burgfräulein und Ritter gesucht: ${e.name} liegt ${fmtKm(e.dist)} km von mir.`,
            e => `👑 Königlicher Ausflug: Bis ${e.name} sind es von mir nur ${fmtKm(e.dist)} km.`
        ]
    },
    see: {
        match: t => t.name && t.natural === "water" && t.water === "lake",
        query: `way(AROUND)[natural=water][water=lake][name];`,
        nearPlace: "ortsteil", // "Roter Weiher bei Waltershofen": sonst weiß keiner, wo der kleine Weiher ist
        sort: byDist,
        texts: [
            e => `🏞️ Seen-Tipp für eine schöne Runde: ${e.name}, nur ${fmtKm(e.dist)} km von mir entfernt.`,
            e => `💧 Wasser in Sicht: ${e.name} liegt ${fmtKm(e.dist)} km von mir entfernt.`,
            e => `🦆 Einmal ums Ufer laufen? ${e.name} ist ${fmtKm(e.dist)} km von mir entfernt.`,
            e => `🏞️ Seeblick inklusive: ${e.name}, nur ${fmtKm(e.dist)} km von mir.`,
            e => `🌊 Abkühlung nach dem Lauf: ${e.name} liegt ${fmtKm(e.dist)} km von mir entfernt.`,
            e => `💧 Am Wasser läuft es sich am schönsten: ${e.name}, ${fmtKm(e.dist)} km von mir.`
        ]
    },
    aussicht: {
        match: t => t.name && t.tourism === "viewpoint",
        query: `node(AROUND)[tourism=viewpoint][name];`,
        sort: byDist,
        texts: [
            e => `👀 Aussichts-Tipp: ${e.name}, ${fmtKm(e.dist)} km von mir entfernt.`,
            e => `🌄 Für den Weitblick: ${e.name} ist nur ${fmtKm(e.dist)} km von mir entfernt.`,
            e => `🔭 Die Welt von oben: ${e.name} liegt ${fmtKm(e.dist)} km von mir entfernt.`,
            e => `🌅 Panorama gefällig? ${e.name}, nur ${fmtKm(e.dist)} km von mir.`,
            e => `👀 Hier lohnt sich der Blick: ${e.name} ist ${fmtKm(e.dist)} km von mir entfernt.`,
            e => `🌄 Gute Aussichten: Bis ${e.name} sind es von mir ${fmtKm(e.dist)} km.`
        ]
    }
};

// Höhenunterschied zu meinem Standort (Location liefert die Höhe meist mit)
let myAltitude = null;
// Ein Berg muss mindestens so weit vom nächsthöheren Gipfel entfernt sein, um als Tipp zu taugen
const MIN_DOMINANCE_KM = 3;

function dominanceText(e) {
    return e.iso >= 5 ? ` Im Umkreis von ${Math.round(e.iso)} km gibt es keinen höheren Gipfel.` : "";
}

function climbText(e) {
    if (myAltitude == null) return "";
    let diff = eleOf(e) - Math.round(myAltitude);
    return diff > 50 ? ` Von hier wären das ${diff} Höhenmeter bergauf. 💪` : "";
}

// Vergleich mit bekannten Höhen
function compareText(e) {
    let ele = eleOf(e);
    let zugspitze = 2962;
    if (ele >= zugspitze) return ` Sogar höher als die Zugspitze! 🤯`;
    let pct = Math.round(ele / zugspitze * 100);
    return ` Das ist ${pct} % der Zugspitze. 🇩🇪`;
}

function capacityText(e) {
    let cap = parseInt(e.tags.capacity, 10);
    return cap > 0 ? ` Platz für ${cap.toLocaleString("de-DE")} Fans! 📣` : "";
}

const USEFUL_TAGS = ["name", "ele", "description", "brewery", "website", "start_date", "historic",
    "castle_type", "heritage", "operator", "wikipedia", "capacity", "sport", "tourism", "club"];

function usefulTags(tags) {
    let out = {};
    for (let k of USEFUL_TAGS) if (tags[k]) out[k] = tags[k];
    return out;
}

function overpassReason(text) {
    let m = text.match(/<remark>([\s\S]*?)<\/remark>/i)
        || text.match(/(runtime error[^<]*|rate_limited[^<]*|Too Many Requests[^<]*|Dispatcher_Client[^<]*|timeout[^<]*)/i);
    let reason = m ? m[1] : text.replace(/<[^>]+>/g, " ");
    return reason.replace(/\s+/g, " ").trim().slice(0, 120);
}

async function overpass(query) {
    let problems = [];
    for (let endpoint of OVERPASS) {
        let host = endpoint.split("/")[2];
        try {
            let req = new Request(endpoint);
            req.method = "POST";
            req.timeoutInterval = 12;
            req.headers = { "Content-Type": "application/x-www-form-urlencoded", "User-Agent": UA };
            req.body = `data=${encodeURIComponent(query)}`;
            let text = await req.loadString();
            let status = req.response ? req.response.statusCode : "?";
            let json = null;
            try {
                json = JSON.parse(text);
            } catch (e) {
                problems.push(`${host}: HTTP ${status}, ${overpassReason(text)}`);
                await sleep(status === 429 ? 5000 : 1500);
                continue;
            }
            if (json && Array.isArray(json.elements) && !(json.remark && !json.elements.length)) return json.elements;
            problems.push(`${host}: ${json && json.remark ? json.remark : "leere Antwort"}`);
        } catch (e) {
            problems.push(`${host}: ${e}`);
        }
    }
    throw new Error(problems.join(" / ") || "Overpass nicht erreichbar");
}

// Wikipedia-Text in Sätze teilen (ohne bei Abkürzungen wie "ü. NHN" oder "z. B." zu trennen)
function sentences(text) {
    let out = [];
    let re = /[\s\S]*?[a-zäöüß)]{2}[.!?](?=\s+[A-ZÄÖÜ„"]|\s*$)/g;
    let m;
    while ((m = re.exec(text)) !== null) {
        if (!m[0].trim()) break;
        out.push(m[0].trim());
    }
    return out;
}

// Einen kurzen, neuen Satz aus Wikipedia wählen: keinen, der nur Name/Höhe wiederholt, und keinen zu langen
function bestSentence(text, e) {
    let ele = e.tags.ele ? String(Math.round(parseFloat(e.tags.ele))) : null;
    let all = sentences(text);
    let fresh = all.filter(x => x.length <= 170 && !(ele && x.includes(ele)));
    if (fresh.length) return fresh[0];
    // Sonst der erste Satz, aber nur wenn er kurz genug ist – nie mitten im Wort abschneiden
    return all.length && all[0].length <= 170 ? all[0] : null;
}

// Kurzer Wikipedia-Satz zu einem Ort mit wikipedia-Tag in OpenStreetMap (z. B. "de:Hochgrat")
async function wikiSnippet(tag) {
    if (!tag) return null;
    let m = String(tag).match(/^de:(.+)$/);
    if (!m) return null;
    try {
        let s = await getJSON(`https://de.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(m[1].replace(/ /g, "_"))}`);
        return s.extract && s.extract.length > 40 ? s.extract : null;
    } catch (e) {
        return null;
    }
}

// Overpass-Ergebnisse je Kategorie und Gegend (Raster von ca. 4–6 km) 30 Tage zwischenspeichern:
// morgens im Hintergrund ist Overpass oft überlastet, dann hilft der Speicher.
// Der Speicher gilt nur für das Rasterfeld, in dem man gerade ist: woanders wird neu abgefragt
// (gespeicherte Daten anderer Gegenden werden nie benutzt), und die Entfernung wird immer vom aktuellen Standort berechnet.
const osmCachePath = fm.joinPath(fm.documentsDirectory(), "morgen-osm-cache.json");
const OSM_CACHE_DAYS = 30;

function loadOsmCache() {
    try {
        return fm.fileExists(osmCachePath) ? JSON.parse(fm.readString(osmCachePath)) : {};
    } catch (e) {
        return {};
    }
}

function osmCacheKey(cat, pos) {
    let v = OSM_CATEGORIES[cat] && OSM_CATEGORIES[cat].cacheVersion;
    return `${cat}${v ? "v" + v : ""}@${(Math.round(pos.latitude * 20) / 20).toFixed(2)},${(Math.round(pos.longitude * 20) / 20).toFixed(2)}`;
}

// Je Kategorie eine kleine Abfrage (eine große Sammelabfrage war Overpass zu schwer) mit eigenem Speicher
// Laufbahnen sind in OSM oft in Stücke zerlegt (Geraden, Kurven): zusammenhängende Stücke zu einer Anlage
// zusammenfassen und messen. Rundbahn = mindestens 190 m lang UND breit (nicht nur eine gerade Sprintbahn).
function trackSites(elements) {
    let parts = elements.map(e => {
        let g = (e.geometry || (e.members || []).filter(m => m.role !== "inner").flatMap(m => m.geometry || []))
            .filter(p => p && p.lat != null);
        return { tags: e.tags || {}, g };
    }).filter(p => p.g.length >= 2);
    let lat0 = parts.length ? parts[0].g[0].lat : 0;
    let kx = 111320 * Math.cos(lat0 * Math.PI / 180), ky = 110574;
    parts.forEach(p => { p.xy = p.g.map(q => [q.lon * kx, q.lat * ky]); });
    // Zusammenfassen, wenn sich zwei Stücke auf 20 m nahekommen
    let group = parts.map((_, i) => i);
    let find = i => group[i] === i ? i : (group[i] = find(group[i]));
    let near = (a, b) => a.xy.some(p => b.xy.some(q => Math.abs(p[0] - q[0]) < 20 && Math.abs(p[1] - q[1]) < 20));
    for (let i = 0; i < parts.length; i++)
        for (let j = i + 1; j < parts.length; j++)
            if (find(i) !== find(j) && near(parts[i], parts[j])) group[find(i)] = find(j);
    let sites = {};
    parts.forEach((p, i) => (sites[find(i)] = sites[find(i)] || []).push(p));
    return Object.values(sites).map(list => {
        let pts = list.flatMap(p => p.xy);
        let mx = pts.reduce((a, p) => a + p[0], 0) / pts.length, my = pts.reduce((a, p) => a + p[1], 0) / pts.length;
        let sxx = 0, syy = 0, sxy = 0;
        for (let [x, y] of pts) { sxx += (x - mx) ** 2; syy += (y - my) ** 2; sxy += (x - mx) * (y - my); }
        sxx /= pts.length; syy /= pts.length; sxy /= pts.length;
        // Schmalste Ausdehnung (kleinere Hauptachse): gerade Bahn ≈ 2–4 m, 400-m-Rundbahn ≈ 25 m
        let minor = Math.sqrt(Math.max(0, (sxx + syy) / 2 - Math.sqrt(((sxx - syy) / 2) ** 2 + sxy * sxy)));
        let len = 0;
        for (let p of list) for (let i = 1; i < p.xy.length; i++) len += Math.hypot(p.xy[i][0] - p.xy[i - 1][0], p.xy[i][1] - p.xy[i - 1][1]);
        let named = list.find(p => p.tags.name);
        let tags = Object.assign({}, ...list.map(p => p.tags), named ? { name: named.tags.name } : {});
        return { lat: my / ky, lon: mx / kx, tags, lap: Math.round(len), width: Math.round(minor) };
    });
}

async function osmElements(cat, pos, allowFetch = true) {
    let c = OSM_CATEGORIES[cat];
    let cache = loadOsmCache();
    let key = osmCacheKey(cat, pos);
    let hit = cache[key];
    if (hit && Date.now() - hit.time < OSM_CACHE_DAYS * DAY) return hit.elements;
    if (!allowFetch && hit) return hit.elements;

    let around = `around:${(c.fetchKm || c.radiusKm || FACT_RADIUS_KM) * 1000},${pos.latitude.toFixed(5)},${pos.longitude.toFixed(5)}`;
    try {
        let elements = await overpass(`[out:json][timeout:25];(${c.query.replace(/AROUND/g, around)});out ${c.out ? c.out : "center tags"};`);
        let slim = (c.combine ? c.combine(elements) : elements
            .map(e => ({ lat: e.lat, lon: e.lon, center: e.center, tags: e.tags })))
            .filter(e => e.tags && c.match(e.tags));
        cache = loadOsmCache(); // frisch lesen, falls inzwischen etwas dazukam
        cache[key] = { time: Date.now(), elements: slim };
        fm.writeString(osmCachePath, JSON.stringify(cache));
        return slim;
    } catch (e) {
        if (hit) return hit.elements; // lieber alte Daten als gar keine
        throw e;
    }
}

// In der App: alle Kategorien für die aktuelle Gegend nacheinander vorladen, mit Pausen,
// damit Overpass nicht bremst. Bereits gespeicherte Kategorien werden übersprungen.
async function warmOsmCache(pos, maxMs = 120000) {
    let counts = [];
    let started = Date.now();
    for (let cat of Object.keys(OSM_CATEGORIES)) {
        // Zeitgrenze (im Hintergrund knapp, sonst bricht iOS ab); der Rest kommt beim nächsten Vorladen
        if (started === -Infinity || Date.now() - started > maxMs) {
            counts.push(`${cat} später`);
            continue;
        }
        let cached = loadOsmCache()[osmCacheKey(cat, pos)];
        if (cached && Date.now() - cached.time < OSM_CACHE_DAYS * DAY) {
            counts.push(`${cat} ${cached.elements.length}`);
            continue;
        }
        let ok = false;
        for (let attempt = 0; attempt < 2 && !ok; attempt++) {
            try {
                if (attempt) await sleep(8000);
                let els = await osmElements(cat, pos);
                counts.push(`${cat} ${els.length}`);
                ok = true;
            } catch (e) {
                if (attempt) errors.push(`Vorladen ${cat}: ${e}`);
            }
        }
        if (!ok) {
            // Alle Server antworten nicht: den Rest gar nicht erst versuchen, das kostet nur Zeit
            counts.push(`${cat} ✗`);
            started = -Infinity;
            continue;
        }
        await sleep(2000);
    }
    output.cacheWarmed = counts.join(", ");
}

// Nächster Ort zu einem Punkt (Geocoding des iPhones, keine weitere Abfrage im Netz nötig)
async function placeNear(lat, lon, district = false) {
    try {
        let geo = await Location.reverseGeocode(lat, lon, "de_DE");
        let g = geo && geo[0];
        return g ? ((district ? g.subLocality : null) || g.locality || g.subLocality || g.subAdministrativeArea || null) : null;
    } catch (e) {
        return null;
    }
}

// Genaue Lage für Orte ohne Namen (z. B. Laufbahnen): Sportanlage/Schule laut Apple, Straße, Stadtteil
async function whereIs(lat, lon) {
    try {
        let geo = await Location.reverseGeocode(lat, lon, "de_DE");
        let g = geo && geo[0];
        if (!g) return null;
        let aoi = (g.areasOfInterest || [])[0];
        let parts = [aoi, g.thoroughfare, g.subLocality || g.locality].filter(Boolean);
        parts = parts.filter((x, i) => parts.indexOf(x) === i);
        return parts.length ? parts.join(", ") : null;
    } catch (e) {
        return null;
    }
}

async function osmFact(cat, pos, used, onlyNew = false) {
    let c = OSM_CATEGORIES[cat];
    let elements = await osmElements(cat, pos);

    let seen = new Set();
    let items = elements
        .map(e => {
            let tags = e.tags || {};
            let lat = e.lat != null ? e.lat : (e.center && e.center.lat);
            let lon = e.lon != null ? e.lon : (e.center && e.center.lon);
            let name = c.nameOf ? c.nameOf({ tags }) : tags.name;
            // Ohne Namen: über die Lage eindeutig machen
            let id = name || `${lat && lat.toFixed(3)},${lon && lon.toFixed(3)}`;
            return { name, id, tags, lat, lon, lap: e.lap, width: e.width };
        })
        .filter(e => (e.name || c.unnamedOk) && e.lat != null && !seen.has(e.id) && seen.add(e.id));
    items.forEach(e => { e.dist = distanceKm(pos.latitude, pos.longitude, e.lat, e.lon); });
    if (c.prepare) c.prepare(items);
    // Gespeicherte Daten können von einem Standort ein paar km weiter stammen: nur nehmen, was von HIER im Umkreis liegt
    let maxKm = c.radiusKm || FACT_RADIUS_KM;
    items = items.filter(e => e.dist <= maxKm);
    if (c.filter) items = items.filter(c.filter);
    items.sort(c.sort);

    let fresh = items.filter(e => !used.includes(`${cat}:${e.id}`));
    if (onlyNew && !fresh.length) return null;
    let pool = (fresh.length ? fresh : items).slice(0, c.pool || 5);
    if (!pool.length) return null;
    let e = randomItem(pool);
    e.nearest = e === items[0]; // "die nächste …" nur, wenn es wirklich die nächste ist

    if (c.nearPlace) {
        let place = await placeNear(e.lat, e.lon, c.nearPlace === "ortsteil");
        if (place && !e.name.includes(place)) e = { ...e, name: `${e.name} bei ${place}` };
    }
    // Ohne Namen weiß keiner, welche Bahn gemeint ist: Lage dazuschreiben
    let where = !e.name && c.unnamedOk ? await whereIs(e.lat, e.lon) : null;
    let tpl = pickTemplate(cat, c.texts.length);
    let text = c.texts[tpl](e);
    if (where) text += ` 📍 Zu finden: ${where}.`;
    let snippet = await wikiSnippet(e.tags.wikipedia);
    let extra = snippet ? bestSentence(snippet, e) : null;
    if (extra) text += ` ${extra}`;

    return {
        key: `${cat}:${e.id}`,
        tpl,
        text,
        details: `Kategorie: ${cat}. Name: ${e.name || "ohne Namen"}. ${e.gasthof ? "Gasthof mit Brauerei-Eintrag – nicht sicher, ob dort noch gebraut wird, also nur „Brauereigasthof“ sagen. " : ""}${e.nearest ? "" : "Nicht der nächstgelegene Ort dieser Art – nicht „der/die nächste“ schreiben. "}${where ? `Lage: ${where}. ` : ""}Entfernung vom Absender: ${fmtKm(e.dist)} km. ` +
            (e.iso != null ? `Dominanz (Entfernung zum nächsthöheren Gipfel): ${fmtKm(e.iso)} km. ` : "") +
            (myAltitude != null ? `Höhe des Absenders: ${Math.round(myAltitude)} m. ` : "") +
            `Daten aus OpenStreetMap: ${JSON.stringify(usefulTags(e.tags))}` +
            (snippet ? `\nWikipedia: ${shorten(snippet, 1000)}` : "")
    };
}

// ---------- Täglicher Fakt: Wikipedia ----------

// Ohne Claude nur Artikel, deren Anfang schon für sich spannend ist – Gemeinde-, Ortsteil- und Verwaltungsartikel
// beginnen fast immer trocken ("X ist eine Gemeinde im Landkreis ..."). Mit Claude: ganzer Artikeltext, Claude sucht das Kurioseste.
// Nur die Art des Artikels zählt: „Schloss im Landkreis Ravensburg“ ist spannend, „Gemeinde im Landkreis …“ nicht.
const DRY_DESCRIPTION = /^(Gemeinde|Ortsteil|Stadtteil|Ortschaft|Gemarkung|Dorf|Weiler|Einöde|Markt|Stadt|Kreisstadt|Große Kreisstadt|Landkreis|Pfarrei|Verwaltung\w*|Bahnstrecke|Straße)\b/i;
const DRY_START = /^[^.]{0,80}\b(ist|war) (eine?|der|die|das) (ehemalige )?(Gemeinde|Ortsteil|Stadtteil|Ortschaft|Gemarkung|Dorf|Weiler|Einöde|Stadt|Kreisstadt|Markt|Pfarrei|Straße)\b/i;

async function wikiFullText(title) {
    let q = await getJSON("https://de.wikipedia.org/w/api.php?action=query&prop=extracts&explaintext=1&format=json" +
        `&exchars=6000&titles=${encodeURIComponent(title)}`);
    let page = q.query && q.query.pages && Object.values(q.query.pages)[0];
    return page && page.extract ? page.extract : null;
}

// Einleitungen für Wikipedia-Fakten, reihum wie die Texte der anderen Kategorien
const WIKI_INTROS = ["📜 Wusstest du schon?", "🤓", "📚 Fun Fact aus meiner Ecke:", "🧐 Schon gewusst?",
    "📜 Kleine Geschichtsstunde:", "💡 Heute gelernt:"];
let WIKI_INTRO_USED = null;
function wikiIntro() {
    WIKI_INTRO_USED = pickTemplate("geschichte", WIKI_INTROS.length);
    return WIKI_INTROS[WIKI_INTRO_USED];
}

async function wikiFact(pos, used) {
    let gs = await getJSON("https://de.wikipedia.org/w/api.php?action=query&list=geosearch&format=json" +
        `&gscoord=${pos.latitude}%7C${pos.longitude}&gsradius=10000&gslimit=50`);
    // Verwaltungs- und Schutzgebiets-Artikel sind als Fakt eher trocken
    let boring = /^Liste\b|Schutzgebiet|FFH|Vogelschutz|Natura 2000|Wasserschutz|Bahnhof|Haltepunkt|Bundesstraße|Landesstraße|Kreisstraße|Verwaltungsverband|Gemeindeverwaltungsverband|Wahlkreis|Postleitzahl/;
    let pages = ((gs.query && gs.query.geosearch) || []).filter(p => !boring.test(p.title));
    let fresh = pages.filter(p => !used.includes(`geschichte:${p.title}`));
    let withClaude = Keychain.contains(CLAUDE_KEY);

    for (let p of shuffle(fresh.length ? fresh : pages).slice(0, withClaude ? 2 : 12)) {
        let s = await getJSON(`https://de.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(p.title.replace(/ /g, "_"))}`);
        if (!s.extract || s.extract.length < 60) continue;
        if (withClaude) {
            let full = (await wikiFullText(p.title).catch(() => null)) || s.extract;
            return {
                key: `geschichte:${p.title}`,
                text: `${wikiIntro()} ${shorten(s.extract, 260)}`,
                tpl: WIKI_INTRO_USED,
                funny: true,
                details: `Kategorie: Kurioses aus der Gegend. Wikipedia-Artikel „${p.title}“ ` +
                    `(${fmtKm(p.dist / 1000)} km vom Absender entfernt):\n${full}`
            };
        }
        // Ohne Claude: trockene Artikel überspringen, nur einen kurzen ganzen Satz nehmen
        if (DRY_DESCRIPTION.test(s.description || "") || DRY_START.test(s.extract)) continue;
        // Reine Lagesätze („… liegt auf dem Gebiet der Gemeinde X im Landkreis Y“) sagen nichts – den nächsten Satz nehmen
        let LOCATION = /\b(liegt|befindet sich|gehört)\b[^.]*\b(Gemeinde|Landkreis|Gemarkung|Stadtgebiet|Ortsteil|Bundesland|Regierungsbezirk|Baden-Württemberg|Bayern)\b/i;
        let first = sentences(s.extract).find(x => x.length <= 200 && !LOCATION.test(x));
        if (!first) continue;
        return {
            key: `geschichte:${p.title}`,
            text: `${wikiIntro()} ${first}`,
            tpl: WIKI_INTRO_USED,
            details: `Kategorie: Wissenswertes. Wikipedia-Artikel „${p.title}“: ${shorten(s.extract, 1200)}`
        };
    }
    return null;
}

// ---------- Täglicher Fakt: parkrun (freitags) ----------

function parkrunFact() {
    if (!output.nearestParkrun) return null;
    let day = new Date().getDay();
    let where = `der ${output.nearestParkrun}, nur ${fmtKm(output.nearestDistanceKm)} km von mir entfernt`;
    let text, when;
    if (day === 5) {
        text = `🏃 Morgen ist Parkrun-Samstag! Der nächste ist ${where}. 🌳`;
        when = "Morgen ist Samstag, also parkrun-Tag (Start meist um 9 Uhr).";
    } else if (day === 6) {
        text = `🏃 Heute ist Parkrun-Samstag! Der nächste ist ${where}. 🌳`;
        when = "Heute ist Samstag, also parkrun-Tag (Start meist um 9 Uhr).";
    } else {
        text = `🏃 Für den nächsten Parkrun-Samstag: Der nächste Parkrun ist ${where}. 🌳`;
        when = "parkrun ist jeden Samstag (Start meist um 9 Uhr).";
    }
    return {
        key: null,
        text,
        details: `Kategorie: parkrun. ${when} Nächster parkrun: ${output.nearestParkrun}, ` +
            `${fmtKm(output.nearestDistanceKm)} km entfernt.`
    };
}

// ---------- Täglicher Fakt: von Claude formulieren lassen (optional) ----------

async function polishWithClaude(details, ort) {
    if (!Keychain.contains(CLAUDE_KEY)) return null;
    try {
        let prompt = "Schreib für eine Guten-Morgen-Nachricht, die ich an einen Freund schicke, einen kurzen Fun Fact auf Deutsch. " +
            `Ich (der Absender) bin gerade in ${ort || "der Gegend"}, der Empfänger kann ganz woanders sein: ` +
            "Entfernungen und Nähe beziehen sich auf mich, also z. B. \"von mir entfernt\" oder \"bei mir in der Nähe\", nie \"von dir\". " +
            "Such dir aus den Infos das überraschendste, kurioseste oder lustigste Detail heraus (eine Anekdote, ein Rekord, " +
            "ein schräger Name, eine seltsame Begebenheit) – nicht die Lage, Einwohnerzahl oder Verwaltungszugehörigkeit. " +
            "Erzähl es locker und mit einem Augenzwinkern, wie unter Freunden. Höchstens 2 kurze Sätze, ein passendes Emoji am Anfang, " +
            "keine Anrede, keine Anführungszeichen. Alle Fakten müssen aus den Infos stammen, erfinde nichts dazu:\n\n" + details;
        let req = new Request("https://api.anthropic.com/v1/messages");
        req.method = "POST";
        req.timeoutInterval = 25;
        req.headers = {
            "x-api-key": Keychain.get(CLAUDE_KEY),
            "anthropic-version": "2023-06-01",
            "content-type": "application/json"
        };
        req.body = JSON.stringify({ model: CLAUDE_MODEL, max_tokens: 250, messages: [{ role: "user", content: prompt }] });
        let res = await req.loadJSON();
        let text = res.content && res.content[0] && res.content[0].text;
        return text ? text.trim() : null;
    } catch (e) {
        return null;
    }
}

async function dailyFact(pos) {
    let history = loadHistory();
    let used = history.map(x => x.key);

    // Wochenplan: Mo + Do Berg, Di feste Reihenfolge, Fr parkrun (morgen ist Samstag), sonst zufällig.
    // Nie dieselbe Kategorie wie am Vortag; zuerst nur Ziele, die noch nicht dran waren ("immer was Neues").
    let day = new Date().getDay();
    let others = ["brauerei", "stadion", "laufbahn", "sehenswuerdigkeit", "sehenswuerdigkeit", "burg", "see", "aussicht", "geschichte"];
    const TUESDAY = ["brauerei", "stadion", "burg", "see", "sehenswuerdigkeit", "laufbahn"];
    let yesterday = yesterdaysCategory();
    let tries;
    if (FORCE_CATEGORY) tries = [FORCE_CATEGORY];
    else if (day === 5) tries = ["parkrun"];
    else if (day === 1 || day === 4) tries = ["berg"].concat([...new Set(shuffle(others))]);
    else if (day === 2) tries = TUESDAY.concat([...new Set(shuffle(others))], ["berg"]);
    else tries = [...new Set(shuffle(others))].concat(["berg"]);
    // Reserve in dieser Reihenfolge: Wikipedia (fast immer erreichbar), dann parkrun
    tries = [...new Set(tries.concat(["geschichte", "parkrun"]))];
    if (!FORCE_CATEGORY && yesterday && yesterday !== "parkrun") tries = tries.filter(c => c !== yesterday).concat([yesterday]);
    // Erster Durchgang nur mit Neuem, zweiter (falls nichts Neues in der Nähe) auch mit schon Dagewesenem
    let osmTries = tries.filter(c => OSM_CATEGORIES[c]);
    tries = tries.map(c => ({ cat: c, onlyNew: !!OSM_CATEGORIES[c] })).concat(osmTries.map(c => ({ cat: c, onlyNew: false })));

    let fact = null;
    let factErrors = [];
    let overpassDown = false;
    let started = Date.now();
    for (let { cat, onlyNew } of tries) {
        let isOsm = !!OSM_CATEGORIES[cat];
        // Overpass hat in diesem Lauf schon versagt: nur noch Kategorien mit gespeicherten Daten für hier versuchen
        if (isOsm && overpassDown && !loadOsmCache()[osmCacheKey(cat, pos)]) continue;
        // Zeitgrenze, damit Kurzbefehle das Skript nicht abbricht: nach 40 s nur noch Wikipedia und parkrun
        if (isOsm && Date.now() - started > 40000) continue;
        try {
            if (cat === "parkrun") fact = parkrunFact();
            else if (cat === "geschichte") fact = await wikiFact(pos, used).catch(async e => { await sleep(2000); return await wikiFact(pos, used); });
            else fact = await osmFact(cat, pos, used, onlyNew);
        } catch (e) {
            factErrors.push(`${cat}: ${e}`);
            if (isOsm) overpassDown = true;
        }
        if (fact) {
            output.dailyFactCategory = cat;
            break;
        }
        if (!factErrors.some(x => x.startsWith(`${cat}:`))) factErrors.push(`${cat}: nichts gefunden`);
    }
    if (factErrors.length) output.dailyFactErrors = factErrors.join(" | ");
    if (!fact) throw new Error(factErrors.join(" | ") || "nichts gefunden");

    output.dailyFact = (await polishWithClaude(fact.details, output.ort)) || fact.text;
    history.push({ key: fact.key || null, cat: output.dailyFactCategory, tpl: fact.tpl ?? null, date: Date.now() });
    saveHistory(history);
}

// ---------- Protokoll ----------

// Letzte Läufe als Textdatei im Scriptable-Ordner (Dateien-App → iCloud Drive → Scriptable), damit man sieht,
// was die Automation morgens gemacht hat
function writeLog() {
    try {
        let lfm;
        try {
            lfm = FileManager.iCloud();
            lfm.documentsDirectory();
        } catch (e) {
            lfm = FileManager.local();
        }
        let path = lfm.joinPath(lfm.documentsDirectory(), "Morgen-Nachricht Protokoll.txt");
        let old = lfm.fileExists(path) ? lfm.readString(path) : "";
        let entry = `=== ${new Date().toLocaleString("de-DE")} (${config.runsInApp ? "App" : "Hintergrund"}) ===\n` +
            JSON.stringify(output, null, 2) + "\n\n";
        lfm.writeString(path, (entry + old).slice(0, 30000)); // neueste oben, Länge begrenzt
    } catch (e) {
        // Protokoll ist optional
    }
}

// ---------- Ablauf ----------

// Vorlade-Modus: Kurzbefehl übergibt den Text "vorladen" (z. B. eine Automation nachts um 4 Uhr).
// Lädt nur die OpenStreetMap-Daten für den aktuellen Ort, damit morgens nichts mehr abgefragt werden muss.
function preloadMode() {
    let inputs = [].concat(args.plainTexts || [], typeof args.shortcutParameter === "string" ? [args.shortcutParameter] : []);
    return inputs.some(t => /vorladen/i.test(String(t)));
}

async function preloadOnly() {
    try {
        let pos = await position();
        await warmOsmCache(pos, 40000);
    } catch (e) {
        errors.push(`Vorladen: ${e}`);
    }
    output.mode = "vorladen";
    if (errors.length) output.error = errors.join(" | ");
    console.log(JSON.stringify(output, null, 2));
    writeLog();
    Script.setShortcutOutput(output);
    Script.complete();
}

async function main() {
    if (preloadMode()) return await preloadOnly();
    // Nur wenn noch keine IDs gespeichert sind, einmalig abfragen. Kein Auswahlmenü: Die neue Kurzbefehle-Aktion
    // "Run Script" startet das Skript wie in der App, ein Menü würde die Automation morgens anhalten.
    if (!parkrunIds().length && config.runsInApp) await askIds();

    // 1. Letzter parkrun je parkrunner
    let ids = parkrunIds();
    if (!ids.length) errors.push("Keine parkrun-IDs gespeichert: Skript einmal in Scriptable starten");
    for (let i = 0; i < ids.length; i++) {
        let suffix = i === 0 ? "" : String(i + 1);
        output[`lastParkrun${suffix}`] = null;
        output[`daysSince${suffix}`] = null;
        try {
            let res = await lastParkrun(ids[i]);
            output[`lastParkrun${suffix}`] = res.lastParkrun;
            output[`daysSince${suffix}`] = res.daysSince;
        } catch (e) {
            errors.push(`Ergebnisse ${ids[i]}: ${e}`);
        }
    }

    // 2. Standort, Ort und nächster parkrun
    output.ort = null;
    output.nearestParkrun = null;
    output.nearestDistanceKm = null;
    output.nearestUrl = null;
    output.dailyFact = null;
    output.dailyFactCategory = null;
    let pos = null;
    try {
        pos = await position();
        if (typeof pos.altitude === "number" && pos.altitude > -100) myAltitude = pos.altitude;
        try {
            let geo = await Location.reverseGeocode(pos.latitude, pos.longitude, "de_DE");
            if (geo && geo[0]) output.ort = geo[0].locality || geo[0].subAdministrativeArea || null;
        } catch (e) {
            // Ort ist optional
        }
        let near = await nearestParkrun(pos);
        output.nearestParkrun = near.name;
        output.nearestDistanceKm = near.km;
        output.nearestUrl = near.url;
    } catch (e) {
        errors.push(`Standort/parkrun: ${e}`);
    }

    // 3. Täglicher Fakt
    if (pos) {
        try {
            await dailyFact(pos);
        } catch (e) {
            errors.push(`Tagesfakt: ${e}`);
        }
    }

    // Direkt in Scriptable gestartet: alle Kategorien für hier vorladen
    if (pos && config.runsInApp && !config.runsWithSiri) await warmOsmCache(pos);

    if (errors.length) output.error = errors.join(" | ");
    console.log(JSON.stringify(output, null, 2));
    writeLog();
    Script.setShortcutOutput(output);
    Script.complete();
}

main().catch(e => {
    console.error(e);
    Script.setShortcutOutput({ error: String(e) });
    Script.complete();
});
