const UA = "Mozilla/5.0 Scriptable-Widget-Probe";
const base = "https://www.worldathletics.org/en/competitions/calendar-results";
for (const q of ["?toggle=upcoming&rankingCategoryId=6", "?toggle=upcoming&rankingCategoryId=6&disciplineCategoryId=2", "?toggle=upcoming&countryCode=GER&rankingCategoryId=7", "?toggle=upcoming&areaCode=EUR&rankingCategoryId=1"]) {
  const html = await (await fetch(base + q, { headers: { "User-Agent": UA } })).text();
  const flat = html.replace(/\\"/g, '"');
  const names = [...flat.matchAll(/"name":"([^"]{5,90})","venue":"([^"]*)"/g)].map(m => `${m[1]} @ ${m[2]}`);
  const i = flat.indexOf('"rankingCategory');
  console.log(`Q ${q} len=${html.length} names=${names.length} ${JSON.stringify(names.slice(0, 6))}`);
  console.log(`OBJ ${i >= 0 ? flat.slice(Math.max(0, i - 500), i + 400).replace(/\s+/g, " ") : "-"}`);
}
