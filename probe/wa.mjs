// Gibt es für die Saison-Bestenlisten einen Zeitraum (startDate/endDate) in der Adresse? Nur Parameter-Namen, keine Schlüssel.
const UA = "Mozilla/5.0 Scriptable-Widget-Probe";
const html = await (await fetch("https://www.worldathletics.org/en/stats/top-lists", { headers: { "User-Agent": UA } })).text();
const chunks = [...new Set([...html.matchAll(/src="(\/en\/_next\/static\/chunks\/[^"]+\.js)"/g)].map(m => m[1]))];
for (const c of chunks) {
  const js = await (await fetch("https://www.worldathletics.org" + c, { headers: { "User-Agent": UA } })).text();
  for (const re of [/onStartDateChange/g, /startDate:[a-zA-Z.]+\.get\(|get\("startDate"\)|"startDate"|firstDay|lastDay|dateFrom|fromDate/g, /oversizedTrack/g]) {
    let n = 0;
    for (const m of js.matchAll(re)) {
      if (n++ > 3) break;
      const s = js.slice(Math.max(0, m.index - 400), m.index + 400).replace(/\s+/g, " ");
      if (/da2-|apiKey|x-api-key/i.test(s)) continue;
      console.log(`HIT ${re.source.slice(0, 20)} ${c} ${s}`);
    }
  }
}
