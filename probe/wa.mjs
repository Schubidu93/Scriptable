// Welche Overpass-Server antworten? Kleine Testabfrage (Brauereien um Memmingen)
const q = `[out:json][timeout:25];nwr["craft"="brewery"](around:30000,47.9837,10.1810);out center tags 20;`;
const servers = ["https://overpass-api.de/api/interpreter", "https://lz4.overpass-api.de/api/interpreter", "https://z.overpass-api.de/api/interpreter",
  "https://maps.mail.ru/osm/tools/overpass/api/interpreter", "https://overpass.openstreetmap.ru/api/interpreter", "https://overpass.private.coffee/api/interpreter",
  "https://overpass.kumi.systems/api/interpreter", "https://overpass.osm.jp/api/interpreter", "https://overpass.openstreetmap.fr/api/interpreter"];
for (let round = 1; round <= 2; round++) for (let s of servers) {
  let t = Date.now();
  try {
    let r = await fetch(s, { method: "POST", body: "data=" + encodeURIComponent(q), headers: { "Content-Type": "application/x-www-form-urlencoded", "User-Agent": "Scriptable-Morgen-Nachricht" }, signal: AbortSignal.timeout(30000) });
    let text = await r.text(); let n = "-";
    try { n = JSON.parse(text).elements.length; } catch (e) { n = text.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").slice(0, 100); }
    console.log(`R${round} ${r.status} ${((Date.now() - t) / 1000).toFixed(1)}s ${s.split("/")[2]}: ${n}`);
  } catch (e) { console.log(`R${round} FEHLER ${((Date.now() - t) / 1000).toFixed(1)}s ${s.split("/")[2]}: ${e.cause?.code || e.message}`); }
}
