import fs from "fs";
let src=fs.readFileSync("Morgen_Nachricht.js","utf8");
const trackShape=new Function(src.match(/function trackShape[\s\S]*?\n\}\n/)[0]+";return trackShape")();
const Q='[out:json][timeout:25];(way(around:4000,48.1585,11.5330)[leisure=track][sport~"athletics|running"];);out geom tags;';
for (const h of ["https://overpass.openstreetmap.fr/api/interpreter","https://overpass-api.de/api/interpreter","https://overpass.kumi.systems/api/interpreter","https://maps.mail.ru/osm/tools/overpass/api/interpreter"]) {
  try {
    let r=await fetch(h,{method:"POST",body:"data="+encodeURIComponent(Q),headers:{"Content-Type":"application/x-www-form-urlencoded"},signal:AbortSignal.timeout(40000)});
    let j=JSON.parse(await r.text()); if(!j.elements||!j.elements.length) continue;
    console.log("##### Server",h);
    for (let e of j.elements){let m=trackShape(e.geometry||[]);console.log("BAHN",e.id,e.tags.name||"-",m.lap,"m rund",m.round.toFixed(2),m.lap>=190&&m.round>=0.5?"OK":"raus",m.lat.toFixed(4),m.lon.toFixed(4))}
    break;
  } catch(e){console.log("FEHLER",h,String(e))}
}
