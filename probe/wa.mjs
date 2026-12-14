// Disziplin-Liste aus den mitgelieferten Seitendaten (Name, Kategorie, Geschlecht) – daraus ergeben sich die Adress-Namen
const UA = "Mozilla/5.0 Scriptable-Widget-Probe";
const html = await (await fetch("https://www.worldathletics.org/en/stats/top-lists?year=2026&gender=men", { headers: { "User-Agent": UA } })).text();
const flat = html.replace(/\\"/g, '"');
const seen = new Set();
for (const m of flat.matchAll(/\{[^{}]*"genderlessName":"[^"]*"[^{}]*(?:\{[^{}]*\}[^{}]*)?\}/g)) {
  const o = m[0];
  const g = k => (new RegExp(`"${k}":"([^"]*)"`).exec(o) || [])[1];
  const cat = (/"category":\{[^}]*"name":"([^"]*)"/.exec(o) || [])[1];
  const line = `${g("genderCode")} | ${g("genderlessName")} | ${g("code")} | ${cat}`;
  if (!seen.has(line)) { seen.add(line); console.log("D", line); }
}
console.log("COUNT", seen.size);
for (const k of ["regionCode", "areaScope", "startDate", "bestResultsOnly", "region="]) {
  const i = flat.indexOf(k); console.log(`KEY ${k} ${i >= 0 ? flat.slice(Math.max(0, i - 150), i + 150).replace(/\s+/g, " ") : "-"}`);
}
