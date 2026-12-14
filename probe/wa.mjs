// Namen der Adress-Parameter der neuen Bestenlisten-Seite (nur Parameter wie regionType/bestResultsOnly, keine Schlüssel)
const UA = "Mozilla/5.0 Scriptable-Widget-Probe";
const html = await (await fetch("https://www.worldathletics.org/en/stats/top-lists", { headers: { "User-Agent": UA } })).text();
const chunks = [...new Set([...html.matchAll(/src="(\/en\/_next\/static\/chunks\/[^"]+\.js)"/g)].map(m => m[1]))];
console.log("CHUNKS", chunks.length);
for (const c of chunks) {
  const js = await (await fetch("https://www.worldathletics.org" + c, { headers: { "User-Agent": UA } })).text();
  for (const m of js.matchAll(/regionType|bestResultsOnly|maxResultsByCountry|disciplineCode|ageCategory/g)) {
    const s = js.slice(Math.max(0, m.index - 250), m.index + 250).replace(/\s+/g, " ");
    if (/da2-|apiKey|x-api-key/i.test(s)) continue;
    console.log(`HIT ${c} ${s}`);
  }
}
