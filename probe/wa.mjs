// Morgen-Nachricht: Was finden Wikipedia und Overpass rund um Kißlegg?
const UA = "Scriptable-Morgen-Probe (github.com/Schubidu93/Scriptable)";
const lat = 47.789, lon = 9.884;
const DRY = /Gemeinde|Ortsteil|Stadtteil|Ortschaft|Gemarkung|Dorf|Weiler|Einöde|Markt im|Stadt im|Kreisstadt|Landkreis|Pfarrei|Verwaltung|Bahnstrecke|Straße/i;
const boring = /^Liste\b|Schutzgebiet|FFH|Vogelschutz|Natura 2000|Wasserschutz|Bahnhof|Haltepunkt|Bundesstraße|Landesstraße|Kreisstraße|Verwaltungsverband|Gemeindeverwaltungsverband|Wahlkreis|Postleitzahl/;
let gs = await (await fetch(`https://de.wikipedia.org/w/api.php?action=query&list=geosearch&format=json&gscoord=${lat}%7C${lon}&gsradius=10000&gslimit=50`, { headers: { "User-Agent": UA } })).json();
let pages = gs.query.geosearch.filter(p => !boring.test(p.title));
console.log("Wikipedia Artikel:", gs.query.geosearch.length, "nach Filter:", pages.length);
let ok = 0;
for (let p of pages) {
  let s = await (await fetch(`https://de.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(p.title.replace(/ /g, "_"))}`, { headers: { "User-Agent": UA } })).json();
  let dry = !s.extract || s.extract.length < 60 || DRY.test(s.description || "") || DRY.test(s.extract.slice(0, 120));
  if (!dry) ok++;
  console.log(dry ? "  trocken" : "  OK     ", p.title, "|", (s.description || "").slice(0, 60));
}
console.log("brauchbar ohne Claude:", ok);
let t = Date.now();
let q = `[out:json][timeout:25];(nwr["craft"="brewery"](around:30000,${lat},${lon});nwr["leisure"="stadium"](around:40000,${lat},${lon}););out tags center 50;`;
try {
  let r = await fetch("https://overpass-api.de/api/interpreter", { method: "POST", body: "data=" + encodeURIComponent(q), headers: { "User-Agent": UA } });
  let j = await r.json();
  console.log("Overpass", r.status, j.elements.length, "Treffer in", (Date.now() - t) / 1000, "s:", j.elements.slice(0, 8).map(e => e.tags.name).join(", "));
} catch (e) { console.log("Overpass Fehler", e.message, (Date.now() - t) / 1000, "s"); }
