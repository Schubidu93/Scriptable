import fs from "fs";
let src=fs.readFileSync("Morgen_Nachricht.js","utf8");
const trackSites=new Function(src.match(/function trackSites[\s\S]*?\n\}\n/)[0]+";return trackSites")();
const Q='[out:json][timeout:25];(nwr(around:250,48.1682,11.5270)[~"^(leisure|sport|name)$"~"."];);out geom tags;';
for (const h of ["https://overpass.openstreetmap.fr/api/interpreter","https://overpass.kumi.systems/api/interpreter","https://overpass-api.de/api/interpreter"]) {
  try {
    let r=await fetch(h,{method:"POST",body:"data="+encodeURIComponent(Q),headers:{"Content-Type":"application/x-www-form-urlencoded"},signal:AbortSignal.timeout(40000)});
    let j=JSON.parse(await r.text()); if(!j.elements||!j.elements.length) continue;
    console.log("##### Server",h,j.elements.length);
    for (let e of j.elements) console.log("ELEM",e.type,e.id,JSON.stringify(e.tags),(e.geometry||[]).length,(e.members||[]).length);
    break;
  } catch(e){console.log("FEHLER",h,String(e))}
}
