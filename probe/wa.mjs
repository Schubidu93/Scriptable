import fs from "fs";
let src=fs.readFileSync("Morgen_Nachricht.js","utf8");
const trackSites=new Function(src.match(/function trackSites[\s\S]*?\n\}\n/)[0]+";return trackSites")();
const Q='[out:json][timeout:25];(nwr(around:3000,48.158,11.55)[leisure=track][sport~"athletics|running"];);out geom tags;';
for (const h of ["https://overpass.openstreetmap.fr/api/interpreter","https://overpass.kumi.systems/api/interpreter","https://overpass-api.de/api/interpreter"]) {
  try {
    let r=await fetch(h,{method:"POST",body:"data="+encodeURIComponent(Q),headers:{"Content-Type":"application/x-www-form-urlencoded"},signal:AbortSignal.timeout(40000)});
    let j=JSON.parse(await r.text()); if(!j.elements||!j.elements.length) continue;
    console.log("##### Server",h,j.elements.length);
    for (let e of j.elements.filter(e=>e.type==="relation")) console.log("REL",e.id,JSON.stringify(e.members.map(m=>[m.type,m.role,(m.geometry||[]).length])), e.bounds?"bounds":"", Object.keys(e).join(","));
    for (let s of trackSites(j.elements)) console.log("ANLAGE",s.lap,"m breit",s.width,s.lap>=190&&s.width>=8?"OK":"raus",s.lat.toFixed(4),s.lon.toFixed(4));
    break;
  } catch(e){console.log("FEHLER",h,String(e))}
}
