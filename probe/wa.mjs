const UA = "Mozilla/5.0 Scriptable-Widget-Probe";
const html = await (await fetch("https://www.worldathletics.org/en/stats/top-lists", { headers: { "User-Agent": UA } })).text();
const chunks = [...new Set([...html.matchAll(/src="(\/en\/_next\/static\/chunks\/[^"]+\.js)"/g)].map(m => m[1]))];
for (const c of chunks) {
  const js = await (await fetch("https://www.worldathletics.org" + c, { headers: { "User-Agent": UA } })).text();
  let i = js.indexOf('"toDisciplineCategoryQuerySlug",0,');
  if (i >= 0) console.log(`SLUG ${js.slice(Math.max(0, i - 1800), i).replace(/\s+/g, " ")}`);
  let n = 0;
  for (const m of js.matchAll(/areaScope/g)) {
    if (n++ > 12) break;
    const s = js.slice(Math.max(0, m.index - 200), m.index + 300).replace(/\s+/g, " ");
    if (/da2-|apiKey|x-api-key/i.test(s)) continue;
    console.log(`AREA ${s}`);
  }
}
