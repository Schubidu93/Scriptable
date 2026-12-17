// Wo liegen Gipfel namens Höllberg (Bayern/BW)? Entfernung zu München-Trudering und Memmingen
const q = `[out:json][timeout:25];node[natural=peak][name~"^Höllberg"](47.2,8.9,49.0,12.5);out tags;`;
const r = await fetch("https://overpass.openstreetmap.fr/api/interpreter", { method: "POST", body: "data=" + encodeURIComponent(q), headers: { "Content-Type": "application/x-www-form-urlencoded", "User-Agent": "Scriptable-Morgen-Nachricht" } });
const j = await r.json();
const d = (a, b, c, e) => { const t = x => x * Math.PI / 180; const s = Math.sin(t(c - a) / 2) ** 2 + Math.cos(t(a)) * Math.cos(t(c)) * Math.sin(t(e - b) / 2) ** 2; return 12742 * Math.asin(Math.sqrt(s)); };
for (const e of j.elements) console.log(`GIPFEL ${e.tags.name} ${e.tags.ele} m @ ${e.lat.toFixed(4)},${e.lon.toFixed(4)} · München-Zentrum ${d(48.137, 11.575, e.lat, e.lon).toFixed(1)} km · Trudering ${d(48.125, 11.665, e.lat, e.lon).toFixed(1)} km · Memmingen ${d(47.984, 10.181, e.lat, e.lon).toFixed(1)} km`);
