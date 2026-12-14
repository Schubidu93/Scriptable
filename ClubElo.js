// ClubElo – die besten Vereine nach Elo, mit Veränderung zum Vormonat.
// Die Daten holt alle 6 Stunden ein GitHub-Workflow (scripts/clubelo.mjs); das Widget zeigt nur gespeicherte
// Daten (GitHub-Datei oder der Stand auf dem iPhone). Antippen lädt in der App direkt von clubelo.com und speichert.
// Kleines Widget: Top 5. Mittleres Widget: Top 16, großes Widget: Top 30 – je in zwei Spalten mit Flaggen und Elo-Änderung.

const DATA_URL = "https://raw.githubusercontent.com/Schubidu93/Scriptable/main/data/clubelo.json";

const fm = FileManager.local();
const cachePath = fm.joinPath(fm.cacheDirectory(), "clubelo.json");

// Zeitpunkt der angezeigten Daten (bei Offline-Anzeige der des Zwischenspeichers)
let UPDATED = Date.now();

// Kleine Zeile „aktualisiert 10:42“ unten rechts – in allen Widgets gleich
function addUpdated(widget, note) {
    let date = new Date(UPDATED);
    let df = new DateFormatter();
    df.dateFormat = date.toDateString() === new Date().toDateString() ? "HH:mm" : "dd.MM. HH:mm";
    let row = widget.addStack();
    row.addSpacer();
    let t = row.addText(`${note ? note + " · " : ""}aktualisiert ${df.string(date)}`);
    t.font = Font.mediumSystemFont(8);
    t.textColor = Color.white();
    t.textOpacity = 0.5;
}

// In der App: Rangliste direkt von clubelo.com/Ranking (die frühere Schnittstelle api.clubelo.com
// ist nicht mehr zuverlässig erreichbar). Notfalls im unsichtbaren Browser laden.
async function loadPage(url) {
    try {
        let req = new Request(url);
        req.timeoutInterval = 15;
        let html = await req.loadString();
        if (req.response && req.response.statusCode === 200) return html;
    } catch (e) {
        console.log(`ClubElo: ${e}`);
    }
    let wv = new WebView();
    await wv.loadURL(url);
    return await wv.getHTML();
}

// Tabellenzeilen der Rangliste: Flagge (alt = Länderkürzel), Rang, Vereinsname, Elo
function parseRanking(html) {
    let row = /alt="([A-Z]{3})"[^>]*><\/a>\s*(?:<span[^>]*>)?\s*<small>\s*(\d+)\s*<\/small>\s*(?:<\/span>)?\s*<a href="(\/[^"]+)">([^<]+)<span[^>]*><\/span><\/a><\/td>',\s*'(\d+)'/g;
    let clubs = [], seen = new Set(), m;
    while ((m = row.exec(html))) {
        if (seen.has(m[3])) continue;
        seen.add(m[3]);
        clubs.push({ country: m[1], club: m[4].trim(), elo: Number(m[5]) });
    }
    clubs.sort((a, b) => b.elo - a.elo);
    clubs.forEach((c, i) => { c.rank = i + 1; });
    return clubs;
}

// Der Stand vor 30 Tagen kommt aus der gespeicherten Datei (der Workflow liest ihn aus den Vereinsseiten).
async function loadDirect(stored) {
    let clubs = parseRanking(await loadPage("https://clubelo.com/Ranking"));
    if (clubs.length < 10) throw new Error("ClubElo: Rangliste nicht lesbar");
    let previous = {};
    ((stored && stored.previous) || []).forEach(c => { previous[c.club] = c; });
    return {
        generated: new Date().toISOString(),
        compareDate: stored ? stored.compareDate : null,
        previous: stored ? stored.previous : [],
        clubs: clubs.slice(0, 30).map(c => ({
            ...c,
            prevRank: previous[c.club] ? previous[c.club].rank : null,
            prevElo: previous[c.club] ? previous[c.club].elo : null,
        })),
    };
}

function readCache() {
    try {
        if (fm.fileExists(cachePath)) return JSON.parse(fm.readString(cachePath));
    } catch (e) {}
    return null;
}

const age = data => (data && data.generated ? Date.now() - new Date(data.generated).getTime() : Infinity);

// Auf dem Homescreen nur gespeicherte Daten: die Datei auf GitHub oder der Stand auf dem iPhone (der neuere gilt) –
// sonst bricht iOS das Widget wegen Zeitüberschreitung ab. Nur in der App (Widget antippen) wird ClubElo direkt
// gefragt, notfalls über den unsichtbaren Browser; was dabei ankommt, wird sofort gespeichert.
async function loadData() {
    let fromGitHub = null;
    try {
        let req = new Request(`${DATA_URL}?t=${Math.floor(Date.now() / 600000)}`);
        req.timeoutInterval = 8;
        let data = await req.loadJSON();
        if (data && data.clubs && data.clubs.length) fromGitHub = data;
    } catch (e) {
        console.log(`GitHub: ${e}`);
    }
    let cached = readCache();
    let data = age(fromGitHub) <= age(cached) ? fromGitHub : cached;
    if (!config.runsInWidget && age(data) > 6 * 3600000) {
        try {
            data = await loadDirect(data);
        } catch (e) {
            console.log(`ClubElo direkt: ${e}`);
        }
    }
    if (!data) return null;
    if (data !== cached) fm.writeString(cachePath, JSON.stringify(data));
    UPDATED = new Date(data.generated).getTime();
    // Älter als zwei Tage: im Widget als "alt" kennzeichnen
    if (age(data) > 2 * 86400000) data.stale = true;
    return data;
}

// ClubElo-Länderkürzel → Flagge (England, Schottland als eigene Flaggen)
const COUNTRY_FLAGS = {
    ENG: "🏴󠁧󠁢󠁥󠁮󠁧󠁿", SCO: "🏴󠁧󠁢󠁳󠁣󠁴󠁿", WAL: "🏴󠁧󠁢󠁷󠁬󠁳󠁿", GER: "🇩🇪", ESP: "🇪🇸", ITA: "🇮🇹", FRA: "🇫🇷",
    POR: "🇵🇹", NED: "🇳🇱", BEL: "🇧🇪", AUT: "🇦🇹", SUI: "🇨🇭", TUR: "🇹🇷", GRE: "🇬🇷", DEN: "🇩🇰",
    NOR: "🇳🇴", SWE: "🇸🇪", CZE: "🇨🇿", CRO: "🇭🇷", SRB: "🇷🇸", UKR: "🇺🇦", RUS: "🇷🇺", POL: "🇵🇱",
    BRA: "🇧🇷", ARG: "🇦🇷",
};

const WHITE = Color.white();
const UP = new Color("#34C759");
const DOWN = new Color("#FF453A");
const SAME = new Color("#8E8E93");

function addLabel(stack, text, font, color, opacity = 1) {
    let t = stack.addText(text);
    t.font = font;
    t.textColor = color;
    t.textOpacity = opacity;
    t.lineLimit = 1;
    t.minimumScaleFactor = 0.7;
    return t;
}

function addSymbol(stack, name, size, color) {
    let sym = SFSymbol.named(name);
    sym.applyFont(Font.boldSystemFont(size));
    let img = stack.addImage(sym.image);
    img.imageSize = new Size(size, size);
    img.tintColor = color;
    return img;
}

function background(widget) {
    let gradient = new LinearGradient();
    gradient.colors = [new Color("#2D3E50"), new Color("#141E2A")];
    gradient.locations = [0, 1];
    widget.backgroundGradient = gradient;
}

// Kurznamen, damit die Vereine ins Widget passen (sonst der Name von ClubElo)
const SHORT_NAMES = {
    "Barcelona": "Barça", "Real Madrid": "Real", "Bayern München": "Bayern", "Paris SG": "PSG",
    "Internazionale": "Inter", "Atlético": "Atlético", "Man United": "Man Utd", "Dortmund": "BVB", "Bournemouth": "B'mouth", "Leverkusen": "Bayer 04", "Liverpool": "LFC",
    "Aston Villa": "Villa", "Newcastle": "Newcastle", "Juventus": "Juve", "Tottenham": "Spurs",
    "RB Leipzig": "Leipzig", "Frankfurt": "Frankfurt", "Sporting": "Sporting", "Galatasaray": "Galata",
};
const shortName = c => SHORT_NAMES[c.club] || c.club;

// Fester, schmaler Bereich mit rechtsbündigem Inhalt
function addColumn(stack, width) {
    let col = stack.addStack();
    col.size = new Size(width, 0);
    col.addSpacer();
    return col;
}

function eloTrend(c) {
    if (c.prevElo == null) return { color: SAME, symbol: "minus", text: "neu" };
    let diff = c.elo - c.prevElo;
    if (diff > 0) return { color: UP, symbol: "arrowtriangle.up.fill", text: `+${diff}` };
    if (diff < 0) return { color: DOWN, symbol: "arrowtriangle.down.fill", text: `${diff}` };
    return { color: SAME, symbol: "minus", text: "±0" };
}

// Platzierungsveränderung: "↑2" grün, "↓1" rot, sonst leer
function rankChange(c) {
    if (c.prevRank == null || c.prevRank === c.rank) return null;
    let up = c.prevRank > c.rank;
    return { text: `${up ? "↑" : "↓"}${Math.abs(c.prevRank - c.rank)}`, color: up ? UP : DOWN };
}

function addHeader(widget, data, compact) {
    let header = widget.addStack();
    header.centerAlignContent();
    addLabel(header, compact ? "ClubElo" : "⚽️ ClubElo", Font.semiboldSystemFont(compact ? 13 : 15), WHITE);
    header.addSpacer();
    let info = `ggü. ${compact ? "Vormonat" : "vor 30 Tagen"}${data && data.stale ? " · älterer Stand" : ""}`;
    // Im mittleren Widget steht die Uhrzeit oben, damit unten Platz für mehr Zeilen bleibt
    if (data && FAMILY === "medium") {
        let df = new DateFormatter();
        df.dateFormat = new Date(UPDATED).toDateString() === new Date().toDateString() ? "HH:mm" : "dd.MM. HH:mm";
        info += ` · ${df.string(new Date(UPDATED))}`;
    }
    addLabel(header, info, Font.semiboldSystemFont(compact ? 8 : 10), WHITE, 0.55);
}

// Kleines Widget: Rang, Platzierungsänderung, Verein, Elo und Trend-Pfeil
function addSmallRow(stack, c) {
    let row = stack.addStack();
    row.centerAlignContent();
    let rank = row.addStack();
    rank.size = new Size(12, 0);
    addLabel(rank, `${c.rank}`, Font.semiboldMonospacedSystemFont(11), WHITE, 0.6);
    let change = rankChange(c);
    let changeCol = row.addStack();
    changeCol.size = new Size(16, 0);
    if (change) addLabel(changeCol, change.text, Font.boldSystemFont(8), change.color);
    addLabel(row, shortName(c), Font.semiboldSystemFont(12), WHITE);
    row.addSpacer(3);
    row.addSpacer();
    addLabel(row, `${c.elo}`, Font.mediumMonospacedSystemFont(11), WHITE, 0.85);
    row.addSpacer(3);
    let trend = eloTrend(c);
    addSymbol(row, trend.symbol, 8, trend.color);
}

// Mittleres Widget: zusätzlich Flagge und Elo-Differenz als Zahl (Farbe zeigt die Richtung)
function addMediumRow(stack, c) {
    let row = stack.addStack();
    row.centerAlignContent();
    let rank = row.addStack();
    rank.size = new Size(16, 0);
    addLabel(rank, `${c.rank}`, Font.semiboldMonospacedSystemFont(10), WHITE, 0.6).minimumScaleFactor = 1;
    let change = rankChange(c);
    let changeCol = row.addStack();
    changeCol.size = new Size(14, 0);
    if (change) addLabel(changeCol, change.text, Font.boldSystemFont(8), change.color);
    let flag = COUNTRY_FLAGS[c.country];
    // Name ohne Verkleinerung, damit alle Zeilen gleich groß sind (lieber „…“ am Ende)
    let name = addLabel(row, `${flag ? flag + " " : ""}${shortName(c)}`, Font.semiboldSystemFont(10), WHITE);
    name.minimumScaleFactor = 0.9;  // lange Namen höchstens leicht verkleinert
    row.addSpacer(1);
    row.addSpacer();
    addLabel(row, `${c.elo}`, Font.mediumMonospacedSystemFont(9), WHITE, 0.85).minimumScaleFactor = 1;
    let trend = eloTrend(c);
    let diff = addColumn(row, 29);
    let label = addLabel(diff, trend.text, Font.semiboldMonospacedSystemFont(9), trend.color);
    label.minimumScaleFactor = 1;
}

function buildSmall(widget, data) {
    addHeader(widget, data, true);
    widget.addSpacer(6);
    data.clubs.slice(0, 5).forEach((c, i) => {
        if (i > 0) widget.addSpacer(4);
        addSmallRow(widget, c);
    });
    widget.addSpacer();
}

function buildMedium(widget, data) {
    addHeader(widget, data, false);
    widget.addSpacer(FAMILY === "large" ? 6 : 4);
    let row = widget.addStack();
    let rows = FAMILY === "large" ? 15 : 8;  // Zeilen je Spalte
    [data.clubs.slice(0, rows), data.clubs.slice(rows, 2 * rows)].forEach((list, i) => {
        if (i > 0) row.addSpacer(10);
        let col = row.addStack();
        col.layoutVertically();
        list.forEach((c, j) => {
            if (j > 0) col.addSpacer(FAMILY === "large" ? 5 : 1);
            addMediumRow(col, c);
        });
        col.addSpacer();
    });
    widget.addSpacer();
}

// In der App: mittleres Widget (Standardgröße)
const FAMILY = config.widgetFamily || "medium";

async function createWidget() {
    let data = await loadData();
    let widget = new ListWidget();
    // Antippen startet das Skript in der App – dort darf es ClubElo direkt laden und speichert das Ergebnis
    widget.url = URLScheme.forRunningScript();
    widget.refreshAfterDate = new Date(Date.now() + 3 * 60 * 60 * 1000);
    background(widget);
    widget.setPadding(12, 14, 4, 14);

    if (!data) {
        addHeader(widget, null, FAMILY !== "medium");
        widget.addSpacer(6);
        addLabel(widget, config.runsInWidget ? "Noch keine Daten – antippen zum Laden" : "ClubElo nicht erreichbar – später erneut versuchen",
            Font.mediumSystemFont(11), WHITE, 0.8);
        widget.addSpacer();
        return widget;
    }
    if (FAMILY === "medium" || FAMILY === "large") buildMedium(widget, data);
    else buildSmall(widget, data);
    if (FAMILY !== "medium") addUpdated(widget);
    return widget;
}

// Ohne Top-Level-await, damit das Skript auch per Function(code)() startet
async function main() {
    let widget = await createWidget();
    if (config.runsInWidget) {
        Script.setWidget(widget);
    } else {
        await widget.presentMedium();
    }
    Script.complete();
}

main().catch(e => {
    console.error(e);
    Script.complete();
});
