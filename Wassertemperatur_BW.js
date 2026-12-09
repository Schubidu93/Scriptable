// Wassertemperaturen – Widget im Stil der iOS-Wetter-Widgets
// Unterstützt: klein, mittel sowie Sperrbildschirm (rechteckig, inline)

const SOURCES = [
    {
        name: "Obersee",
        url: "https://www.wetteronline.de/wassertemperatur-badeseen/baden-wuerttemberg",
        parse: html => {
            let match = html.match(/Obersee\/Kißlegg[\s\S]*?<td class="ttcol">\s*(\d+)\s*&deg;C/i);
            return match ? parseFloat(match[1]) : null;
        },
        // Im Winter misst niemand am Obersee ("- °C") – dann der Riemer See. Dort gibt es keine Messstelle:
        // beide Seiten rechnen den Wert aus Wetterdaten, seatemperature.net mit Nachkommastelle
        winter: {
            name: "Riemer See",
            sources: [
                {
                    url: "https://seatemperature.net/lakes/water-temp-in-riemer-see",
                    parse: html => {
                        let match = plain(html).match(/Current Water Temperature\s*(-?\d+(?:\.\d+)?)\s*°C/i);
                        return match ? Math.round(parseFloat(match[1]) * 10) / 10 : null;
                    },
                },
                {
                    url: "https://www.wassertemperatur.org/riemer-see/",
                    parse: html => {
                        let match = plain(html).match(/Aktuelle Wassertemperatur im Riemer See:\s*(-?\d+(?:[.,]\d+)?)\s*°C/i);
                        return match ? parseFloat(match[1].replace(",", ".")) : null;
                    },
                },
            ],
        },
    },
    {
        name: "Eisbach",
        url: "https://www.gkd.bayern.de/de/fluesse/wassertemperatur/kelheim/muenchen-himmelreichbruecke-16515005/messwerte",
        parse: html => {
            let match = html.match(/<td\s+class="center">(\d+,\d+)<\/td>/);
            return match ? parseFloat(match[1].replace(",", ".")) : null;
        },
    },
    {
        name: "Feringasee",
        url: "https://wasserwacht-unterföhring.de/aktuelles-wetter/",
        parse: html => {
            let match = html.match(/<b>(\d+\.\d+)<\/b>\s*Grad Celius im Wasser/i);
            return match ? Math.round(parseFloat(match[1]) * 10) / 10 : null;
        },
    },
];

// HTML ohne Tags, für Werte, die über mehrere Elemente verteilt sind
function plain(html) {
    return html.replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/gi, " ").replace(/<[^>]+>/g, " ")
        .replace(/&deg;/g, "°").replace(/&nbsp;/g, " ").replace(/\s+/g, " ");
}

const fm = FileManager.local();
const cachePath = fm.joinPath(fm.cacheDirectory(), "wassertemperatur.json");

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

// Alle Quellen parallel laden – fällt eine aus, wird ihr letzter Wert verwendet
async function loadTemperatures() {
    let cache = fm.fileExists(cachePath) ? JSON.parse(fm.readString(cachePath)) : {};
    let results = await Promise.all(SOURCES.map(async source => {
        try {
            let temp = source.parse(await new Request(source.url).loadString());
            if (temp !== null) {
                cache[source.name] = temp;
                delete cache[`${source.name}:ersatz`];
                return { name: source.name, temp, stale: false };
            }
            // Seite erreichbar, aber ohne Wert (Winterpause): Ersatzsee statt des alten Sommerwerts
            if (source.winter) {
                cache[`${source.name}:ersatz`] = source.winter.name;
                for (let alt of source.winter.sources) {
                    try {
                        let t = alt.parse(await new Request(alt.url).loadString());
                        if (t !== null) {
                            cache[source.winter.name] = t;
                            return { name: source.winter.name, temp: t, stale: false };
                        }
                    } catch (e) {
                        console.log(`${source.winter.name}: Abruf fehlgeschlagen: ${e}`);
                    }
                }
            }
        } catch (e) {
            console.log(`${source.name}: Abruf fehlgeschlagen: ${e}`);
        }
        // Offline: letzter Wert – im Winter der des Ersatzsees
        let name = cache[`${source.name}:ersatz`] || source.name;
        let cached = cache[name];
        return { name, temp: cached ?? null, stale: cached != null };
    }));
    if (results.some(r => r.temp !== null && !r.stale)) cache._updated = Date.now();
    else if (cache._updated) UPDATED = cache._updated;
    fm.writeString(cachePath, JSON.stringify(cache));
    return results;
}

function formatTemp(temp) {
    return temp === null ? "–" : `${temp.toFixed(1).replace(".", ",")}°`;
}

function feeling(temp) {
    if (temp === null) return "Keine Daten";
    if (temp < 12) return "Eiskalt";
    if (temp < 17) return "Frisch";
    if (temp < 21) return "Erfrischend";
    if (temp < 24) return "Angenehm";
    return "Badewanne";
}

function addSymbol(stack, name, size, color) {
    let sym = SFSymbol.named(name);
    sym.applyFont(Font.systemFont(size));
    let img = stack.addImage(sym.image);
    img.imageSize = new Size(size, size);
    img.tintColor = color;
    img.resizable = false;
    return img;
}

function addLabel(stack, text, font, color, opacity = 1) {
    let t = stack.addText(text);
    t.font = font;
    t.textColor = color;
    t.textOpacity = opacity;
    t.lineLimit = 1;
    t.minimumScaleFactor = 0.7;
    return t;
}

function background(widget) {
    let gradient = new LinearGradient();
    gradient.colors = [new Color("#3FA9D6"), new Color("#1D6FA8")];
    gradient.locations = [0, 1];
    widget.backgroundGradient = gradient;
}

// Kopfzeile: "Wasser 💧"
function addHeader(stack, white) {
    let header = stack.addStack();
    header.centerAlignContent();
    addLabel(header, "Wasser", Font.semiboldSystemFont(15), white);
    header.addSpacer(4);
    addSymbol(header, "drop.fill", 11, white);
    header.addSpacer();
}

function buildSmall(widget, results) {
    let white = Color.white();
    addHeader(widget, white);
    widget.addSpacer();

    results.forEach((r, i) => {
        if (i > 0) widget.addSpacer(6);
        let row = widget.addStack();
        row.centerAlignContent();
        addLabel(row, r.name, Font.semiboldSystemFont(13), white, 0.85);
        row.addSpacer();
        addLabel(row, formatTemp(r.temp), Font.mediumSystemFont(20), white);
    });

    widget.addSpacer();
}

function buildMedium(widget, results) {
    let white = Color.white();
    let top = widget.addStack();
    top.centerAlignContent();
    addHeader(top, white);

    widget.addSpacer();

    let row = widget.addStack();
    results.forEach((r, i) => {
        if (i > 0) row.addSpacer();
        let col = row.addStack();
        col.layoutVertically();
        addLabel(col, r.name, Font.semiboldSystemFont(13), white, 0.85);
        addLabel(col, formatTemp(r.temp), Font.lightSystemFont(36), white);
        let line = col.addStack();
        line.centerAlignContent();
        addSymbol(line, "water.waves", 11, white);
        line.addSpacer(3);
        addLabel(line, feeling(r.temp), Font.semiboldSystemFont(11), white, 0.85);
    });

    widget.addSpacer();
}

function buildRectangular(widget, results) {
    let header = widget.addStack();
    header.centerAlignContent();
    addSymbol(header, "drop.fill", 11, Color.white());
    header.addSpacer(4);
    addLabel(header, "Wasser", Font.semiboldSystemFont(14), Color.white());
    results.forEach(r => {
        let row = widget.addStack();
        addLabel(row, r.name, Font.regularSystemFont(13), Color.white(), 0.8);
        row.addSpacer();
        addLabel(row, formatTemp(r.temp), Font.semiboldSystemFont(13), Color.white());
    });
}

async function createWidget() {
    let results = await loadTemperatures();
    let family = config.widgetFamily || "small";
    let widget = new ListWidget();
    widget.refreshAfterDate = new Date(Date.now() + 2 * 60 * 60 * 1000);

    switch (family) {
        case "accessoryInline":
        case "accessoryCircular":
            widget.addText(results.map(r => `${r.name.slice(0, 3)} ${formatTemp(r.temp)}`).join(" "));
            break;
        case "accessoryRectangular":
            buildRectangular(widget, results);
            break;
        case "medium":
        case "large":
        case "extraLarge":
            background(widget);
            widget.setPadding(16, 16, 6, 16);
            buildMedium(widget, results);
            addUpdated(widget, results.some(r => r.stale) ? "offline" : "");
            break;
        default:
            background(widget);
            widget.setPadding(16, 16, 6, 16);
            buildSmall(widget, results);
            addUpdated(widget, results.some(r => r.stale) ? "offline" : "");
    }
    return widget;
}

// Ohne Top-Level-await, damit das Skript auch per Function(code)() startet
async function main() {
    let widget = await createWidget();
    if (config.runsInWidget) {
        Script.setWidget(widget);
    } else {
        await widget.presentSmall();
    }
    Script.complete();
}

main().catch(e => {
    console.error(e);
    Script.complete();
});
