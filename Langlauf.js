// Langlauf rund um Kißlegg oder im Großraum München – gespurte Loipen-Kilometer (klassisch / Skating), Schneehöhe
// und Stand. Die Region richtet sich nach dem Standort (näher an München oder an Kißlegg); als Widget-Parameter
// erzwingt "München" bzw. "Allgäu" eine Region. Gespurte Gebiete haben Vorrang (nach Entfernung),
// freie Plätze füllen die nächstgelegenen geschlossenen.
// Die Berichte sammelt stündlich ein GitHub-Workflow (scripts/langlauf.mjs); das Widget lädt die
// fertige Datei und merkt sich den letzten Stand. Mittleres Widget: 6 Gebiete, großes: 8 mit Hinweis.
// Antippen aktualisiert das Widget.

const DATA_URL = "https://raw.githubusercontent.com/Schubidu93/Scriptable/main/data/langlauf.json";
// Jedes Gebiet bringt seine Region, Koordinaten und als Ersatz die Autostrecke (km) ab Rathaus Kißlegg bzw. Marienplatz mit;
// angezeigt wird die Autostrecke ab dem aktuellen Standort
const REGIONS = {
    allgaeu: { title: "Loipen Allgäu", lat: 47.7886, lon: 9.8809 },
    muenchen: { title: "Loipen München", lat: 48.1374, lon: 11.5755 },
};
// Plätze: mittel 6, groß 8 (mit Hinweiszeile)
// Großes Widget: alle Gebiete der Region (Allgäu 12, München 13), mittleres: die 6 wichtigsten
const SLOTS = { medium: 6, large: 13 };

const fm = FileManager.local();
const cachePath = fm.joinPath(fm.cacheDirectory(), "langlauf.json");
const locationPath = fm.joinPath(fm.cacheDirectory(), "langlauf-ort.json");

const WHITE = Color.white();
const OPEN = new Color("#34C759");
const OLD = new Color("#FFD60A");
const CLOSED = new Color("#8E8E93");
const UNKNOWN = new Color("#8E8E93", 0.5);

let UPDATED = Date.now();

async function loadData() {
    try {
        let req = new Request(`${DATA_URL}?t=${Math.floor(Date.now() / 600000)}`);
        req.timeoutInterval = 15;
        let data = await req.loadJSON();
        if (data && data.areas && data.areas.length) {
            fm.writeString(cachePath, JSON.stringify(data));
            return data;
        }
    } catch (e) {
        console.log(`Laden fehlgeschlagen: ${e}`);
    }
    if (fm.fileExists(cachePath)) {
        let data = JSON.parse(fm.readString(cachePath));
        data.stale = true;
        return data;
    }
    return null;
}

// Luftlinie in km
function distanceKm(a, b) {
    let rad = x => x * Math.PI / 180;
    let h = Math.sin(rad(b.lat - a.lat) / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(rad(b.lon - a.lon) / 2) ** 2;
    return 12742 * Math.asin(Math.sqrt(h));
}

// Standort (auf ~100 m, höchstens 10 s); ohne Freigabe/Empfang der zuletzt bekannte, sonst Kißlegg
let HERE = null;
async function currentLocation() {
    try {
        Location.setAccuracyToHundredMeters();
        let loc = await Promise.race([Location.current(), new Promise((_, reject) => Timer.schedule(10000, false, () => reject(new Error("Zeitüberschreitung"))))]);
        let here = { lat: loc.latitude, lon: loc.longitude };
        fm.writeString(locationPath, JSON.stringify(here));
        return here;
    } catch (e) {
        console.log(`Standort nicht verfügbar: ${e}`);
        if (fm.fileExists(locationPath)) return JSON.parse(fm.readString(locationPath));
        return null;
    }
}

// Autostrecke vom Standort zu jedem Gebiet: eine Abfrage beim OSRM-Routenplaner (OpenStreetMap) für alle Gebiete;
// gemerkt, solange man sich weniger als 1 km bewegt. Ohne Netz: Luftlinie × 1,25; ohne Standort: feste Strecke
// ab Kißlegg bzw. Marienplatz aus den Daten.
const routePath = fm.joinPath(fm.cacheDirectory(), "langlauf-strecken.json");

async function applyDistances(areas) {
    let targets = areas.filter(a => a.lat && a.lon);
    if (!HERE || !targets.length) return;
    let cache = null;
    try {
        if (fm.fileExists(routePath)) cache = JSON.parse(fm.readString(routePath));
    } catch (e) {}
    let fresh = cache && distanceKm(cache, HERE) < 1 && targets.every(a => cache.km[a.id] !== undefined);
    if (!fresh) {
        try {
            let coords = [HERE].concat(targets).map(p => `${p.lon.toFixed(5)},${p.lat.toFixed(5)}`).join(";");
            let req = new Request(`https://router.project-osrm.org/table/v1/driving/${coords}?sources=0&annotations=distance`);
            req.timeoutInterval = 8;
            let json = await req.loadJSON();
            if (json.code !== "Ok") throw new Error(json.code);
            let km = {};
            targets.forEach((a, i) => {
                let d = json.distances[0][i + 1];
                if (d !== null && d !== undefined) km[a.id] = d / 1000;
            });
            cache = { lat: HERE.lat, lon: HERE.lon, km };
            fm.writeString(routePath, JSON.stringify(cache));
            fresh = true;
        } catch (e) {
            console.log(`Routenplaner nicht erreichbar: ${e}`);
        }
    }
    for (let a of targets) {
        a.km = fresh && cache.km[a.id] !== undefined ? cache.km[a.id] : distanceKm(HERE, a) * 1.25;
    }
}

async function chooseRegion() {
    let param = (args.widgetParameter || "").toLowerCase();
    if (/m(ü|ue|u)nchen|muc/.test(param)) {
        HERE = await currentLocation();
        return "muenchen";
    }
    if (/allg(ä|ae|a)u|ki(ß|ss)legg/.test(param)) {
        HERE = await currentLocation();
        return "allgaeu";
    }
    let here = HERE = await currentLocation();
    if (!here) return "allgaeu";
    return distanceKm(here, REGIONS.muenchen) < distanceKm(here, REGIONS.allgaeu) ? "muenchen" : "allgaeu";
}

function addLabel(stack, text, font, color = WHITE, opacity = 1) {
    let t = stack.addText(String(text));
    t.font = font;
    t.textColor = color;
    t.textOpacity = opacity;
    t.lineLimit = 1;
    t.minimumScaleFactor = 1;
    return t;
}

function addSymbol(stack, name, size, color = WHITE) {
    let sym = SFSymbol.named(name) || SFSymbol.named("snowflake");
    sym.applyFont(Font.systemFont(size));
    let img = stack.addImage(sym.image);
    let natural = sym.image.size;
    img.imageSize = new Size(natural.height ? size * natural.width / natural.height : size, size);
    img.tintColor = color;
    return img;
}

// Feste Breite, Text links oder rechts (rechts über Ziffern-Leerzeichen in Festbreitenschrift)
function addCell(stack, text, width, font, color = WHITE, opacity = 1) {
    let cell = stack.addStack();
    cell.size = new Size(width, 0);
    let t = addLabel(cell, text, font, color, opacity);
    cell.addSpacer();
    return t;
}

// Feste Breite, Text zentriert – ohne flexiblen Abstand, damit die ganze Breite für den Text bleibt
function addCenteredCell(stack, text, width, font, color = WHITE, opacity = 1) {
    let cell = stack.addStack();
    cell.size = new Size(width, 0);
    cell.centerAlignContent();
    return addLabel(cell, text, font, color, opacity);
}

const DAY = 86400000;

function dayStart(date) {
    let d = new Date(date);
    d.setHours(0, 0, 0, 0);
    return d;
}

// "12:07" (heute), "gestern", "22.03."
function formatStand(iso) {
    if (!iso) return "–";
    let date = new Date(iso);
    let days = Math.round((dayStart(new Date()) - dayStart(date)) / DAY);
    let time = /T\d/.test(iso) ? ` ${String(date.getHours()).padStart(2, "0")}:${String(date.getMinutes()).padStart(2, "0")}` : "";
    if (days === 0) return time ? time.trim() : "heute";
    if (days === 1) return "gestern";
    let pad = n => String(n).padStart(2, "0");
    // Älter als ein knappes Jahr (z. B. Bad Waldsee 03.12.2023): Monat und Jahr („12/23“), damit es nicht aktuell
    // wirkt und in die Spalte passt („03.12.23“ wurde zu „03.12.…“)
    if (days > 300) return `${pad(date.getMonth() + 1)}/${String(date.getFullYear()).slice(2)}`;
    return `${pad(date.getDate())}.${pad(date.getMonth() + 1)}.`;
}

// Ampel: grün = gespurt und Bericht höchstens 2 Tage alt, gelb = gespurt, aber älter, grau = zu / unbekannt
function statusColor(area) {
    if (area.status !== "open") return area.status === "closed" ? CLOSED : UNKNOWN;
    let age = area.updated ? (Date.now() - new Date(area.updated).getTime()) / DAY : 99;
    return age <= 2.5 ? OPEN : OLD;
}

function km(value) {
    if (value === null || value === undefined) return "–";
    if (value === 0) return "0";
    // Ab 10 km ganze Kilometer, abgerundet („15 km“ statt „15,5 km“), darunter mit einer Nachkommastelle
    if (value >= 10) return String(Math.floor(value));
    return String(Math.round(value * 10) / 10).replace(".", ",");
}

function background(widget) {
    let gradient = new LinearGradient();
    gradient.colors = [new Color("#4A90C2"), new Color("#163B5C")];
    gradient.locations = [0, 1];
    widget.backgroundGradient = gradient;
}

function addHeader(widget, data, large, region) {
    let header = widget.addStack();
    header.centerAlignContent();
    addSymbol(header, "figure.skiing.crosscountry", 15);
    header.addSpacer(6);
    addLabel(header, REGIONS[region].title, Font.semiboldSystemFont(15));
    header.addSpacer();
    let open = data ? data.areas.filter(a => a.status === "open").length : 0;
    let info = data ? (open ? `${open} gespurt` : "nichts gespurt") : "";
    let df = new DateFormatter();
    df.dateFormat = "HH:mm";
    let stamp = data && data.stale ? "offline" : `aktualisiert ${df.string(new Date(UPDATED))}`;
    let right = header.addStack();
    right.layoutVertically();
    let a = right.addStack();
    a.addSpacer();
    addLabel(a, info, Font.semiboldSystemFont(11), WHITE, 0.75);
    let b = right.addStack();
    b.addSpacer();
    addLabel(b, stamp, Font.mediumSystemFont(8), WHITE, 0.5);
    widget.addSpacer(large ? 8 : 4);
}

// Feste Spaltenbreiten; die Zahlenspalten sind zentriert ohne flexiblen Abstand (der kostet mindestens 8 pt – daran
// wurde "SCHNEE" zu "SCH…"). Die Namensspalte bekommt den Rest der Widget-Breite (je nach iPhone 329–364 pt)
// Groß zusätzlich Entfernung und Schnee als eigene Spalten
const COL = { dot: 14, dist: 30, classic: 42, skating: 44, snow: 40, stand: 44 };

function widgetWidth() {
    let w = Device.screenSize().width;
    return w >= 428 ? 364 : w >= 390 ? 338 : 329;
}

function nameWidth(large) {
    return widgetWidth() - 32 - COL.dot - COL.classic - COL.skating - (large ? COL.dist + COL.snow : 0) - COL.stand;
}

// Stand rechtsbündig in fester Spalte
function addStand(row, text, font, opacity) {
    let cell = row.addStack();
    cell.size = new Size(COL.stand, 0);
    cell.addSpacer();
    let t = addLabel(cell, text, font, WHITE, opacity);
    t.minimumScaleFactor = 0.8;
    return t;
}

function addColumnTitles(widget, large) {
    let row = widget.addStack();
    let font = Font.semiboldSystemFont(9);
    row.addSpacer(COL.dot);
    addCell(row, "GEBIET", nameWidth(large), font, WHITE, 0.55);
    if (large) addCenteredCell(row, "ENTF.", COL.dist, font, WHITE, 0.55);
    addCenteredCell(row, "KLASS.", COL.classic, font, WHITE, 0.55);
    addCenteredCell(row, "SKATING", COL.skating, font, WHITE, 0.55);
    if (large) addCenteredCell(row, "SCHNEE", COL.snow, font, WHITE, 0.55);
    addStand(row, "STAND", font, 0.55);
    widget.addSpacer(2);
}

function addAreaRow(widget, area, large) {
    let row = widget.addStack();
    row.centerAlignContent();
    // Tippen auf eine Loipe öffnet die Seite ihrer Quelle (nur im mittleren und großen Widget möglich)
    if (area.url) row.url = area.url;
    // Ampelpunkt als gezeichneter Kreis (8 pt) mit festem Abstand – ein flexibler Abstand kostet mindestens 8 pt
    // und hat das "●" halbiert
    let dot = row.addStack();
    dot.size = new Size(COL.dot, 0);
    dot.centerAlignContent();
    let circle = dot.addStack();
    circle.size = new Size(8, 8);
    circle.cornerRadius = 4;
    circle.backgroundColor = statusColor(area);
    dot.addSpacer(COL.dot - 8);
    let open = area.status === "open";
    // Namen in voller Größe; nur im Notfall (sehr lange Namen auf kleinen iPhones) minimal schrumpfen
    let nameBox = row.addStack();
    nameBox.size = new Size(nameWidth(large), 0);
    nameBox.centerAlignContent();
    addLabel(nameBox, area.name, Font.semiboldSystemFont(12), WHITE, open ? 1 : 0.8).minimumScaleFactor = 0.8;
    nameBox.addSpacer();
    if (large) addCenteredCell(row, area.km ? `${Math.round(area.km)} km` : "", COL.dist, Font.mediumSystemFont(9), WHITE, 0.5);
    let num = Font.mediumSystemFont(11.5);
    if (area.classic === null || area.classic === undefined) {
        // Keine Kilometer (z. B. Vogt: Text-Bericht) – Kurzhinweis über beide Spalten
        let word = area.groomed ? `${km(area.groomed)} km gespurt` : open ? "gespurt"
            : area.status === "closed" ? "geschlossen" : "keine Info";
        addCenteredCell(row, word, COL.classic + COL.skating, Font.mediumSystemFont(11), WHITE, open ? 0.9 : 0.55);
    } else {
        // Zweistellige Kilometer („15,5 km“) leicht verkleinern statt „15,5…“
        addCenteredCell(row, `${km(area.classic)} km`, COL.classic, num, WHITE, area.classic ? 1 : 0.5).minimumScaleFactor = 0.75;
        addCenteredCell(row, `${km(area.skating)} km`, COL.skating, num, WHITE, area.skating ? 1 : 0.5).minimumScaleFactor = 0.75;
    }
    // 0 cm bei gespurter Loipe ist die Schneehöhe im Tal (Balderschwang spurt oben am Riedbergpass) – dann lieber „–“
    let snow = area.snow === null || area.snow === undefined || (open && area.snow === 0) ? null : area.snow;
    if (large) addCenteredCell(row, snow === null ? "–" : `${snow} cm`, COL.snow, num, WHITE, snow ? 1 : 0.5);
    // "03.12.23" ist die breiteste Angabe – darf leicht schrumpfen statt "…"
    addStand(row, formatStand(area.updated), Font.mediumSystemFont(11), area.stale ? 0.45 : 0.75);
    (area.noteLines || []).forEach(text => {
        widget.addSpacer(1);
        let line = widget.addStack();
        if (area.url) line.url = area.url;
        line.addSpacer(COL.dot);
        addLabel(line, text, Font.regularSystemFont(10), WHITE, 0.6).minimumScaleFactor = 0.85;
        line.addSpacer();
    });
}

// Hinweis kürzen statt abschneiden: nur der erste Satz, ohne Smileys, von Hand auf höchstens zwei Zeilen
// umbrochen (iOS quetscht mehrzeilige Texte sonst zusammen oder setzt "…")
const NOTE_CHARS = 54;

function noteLines(note) {
    let text = String(note || "").replace(/\s*[:;]-?[)(DP]/g, "").replace(/\s+/g, " ").replace(/\s+([.!?])/g, "$1").trim();
    let first = text.match(/^.*?[.!?](?=\s|$)/);
    if (first && !/\d\.$/.test(first[0])) text = first[0];
    if (!text) return [];
    let lines = [""];
    for (let word of text.split(" ")) {
        let cur = lines[lines.length - 1];
        if (!cur) lines[lines.length - 1] = word;
        else if (cur.length + 1 + word.length <= NOTE_CHARS) lines[lines.length - 1] = `${cur} ${word}`;
        else lines.push(word);
    }
    // Mehr als zwei Zeilen kommen kaum vor (der Abruf kürzt auf ~105 Zeichen)
    if (lines.length > 2) lines = [lines[0], `${lines[1]} …`];
    return lines;
}

const FAMILY = config.widgetFamily || "medium";

// Auswahl: zuerst alle gespurten Gebiete nach Entfernung, freie Plätze dann mit den nächstgelegenen
// geschlossenen auffüllen; angezeigt wird in dieser Reihenfolge (gespurt vor geschlossen)
function pickAreas(areas, slots) {
    let dist = a => a.km || 999;
    let open = areas.filter(a => a.status === "open").sort((a, b) => dist(a) - dist(b));
    let rest = areas.filter(a => a.status !== "open").sort((a, b) => dist(a) - dist(b));
    let picked = open.concat(rest).slice(0, slots);
    // Fest gewählte Gebiete (Balderschwang) immer dabei: statt des entferntesten geschlossenen Gebiets
    for (let pin of areas.filter(a => a.pinned && !picked.includes(a))) {
        let i = picked.map(a => a.status !== "open" && !a.pinned).lastIndexOf(true);
        if (i >= 0) picked.splice(i, 1);
        picked.push(pin);
    }
    let order = a => (a.status === "open" ? 0 : 1) * 1000 + dist(a);
    return picked.slice(0, slots).sort((a, b) => order(a) - order(b));
}

async function createWidget() {
    let large = FAMILY === "large" || FAMILY === "extraLarge";
    let data = await loadData();
    let region = await chooseRegion();
    // Nur die Gebiete der Region (ältere Daten ohne Region gehören zum Allgäu)
    if (data) data.areas = data.areas.filter(a => (a.region || "allgaeu") === region);
    if (data) await applyDistances(data.areas);
    let widget = new ListWidget();
    widget.url = URLScheme.forRunningScript();
    widget.refreshAfterDate = new Date(Date.now() + 60 * 60 * 1000);
    background(widget);
    widget.setPadding(large ? 14 : 11, 16, large ? 12 : 8, 16);

    addHeader(widget, data, large, region);
    if (!data) {
        addLabel(widget, "Keine Loipenberichte – später erneut versuchen", Font.mediumSystemFont(12), WHITE, 0.8);
        widget.addSpacer();
        return widget;
    }
    addColumnTitles(widget, large);
    let areas = pickAreas(data.areas, large ? SLOTS.large : SLOTS.medium);
    // Hinweise nur im großen Widget und nur so viele Zeilen, wie Platz ist (die nächsten Gebiete zuerst).
    // Höhe für Zeilen, Hinweise und Abstände ~274 pt: Gebietszeile ~16, Hinweiszeile ~14, Abstand mind. 2
    const HEIGHT = 274, ROW = 16, NOTE = 14;
    let budget = Math.max(0, Math.floor((HEIGHT - areas.length * ROW - (areas.length - 1) * 2) / NOTE)), used = 0;
    areas = areas.map(area => {
        let lines = large ? noteLines(area.note) : [];
        if (used + lines.length > budget) lines = [];
        used += lines.length;
        return { ...area, noteLines: lines };
    });
    let gap = large ? Math.max(2, Math.min(7, (HEIGHT - areas.length * ROW - used * NOTE) / Math.max(1, areas.length - 1))) : 2;
    areas.forEach((area, i) => {
        if (i > 0) widget.addSpacer(gap);
        addAreaRow(widget, area, large);
    });
    widget.addSpacer();
    return widget;
}

async function main() {
    let widget = await createWidget();
    if (config.runsInWidget) {
        Script.setWidget(widget);
    } else if (FAMILY === "large") {
        await widget.presentLarge();
    } else {
        await widget.presentMedium();
    }
    Script.complete();
}

main().catch(e => {
    console.error(e);
    Script.complete();
});
