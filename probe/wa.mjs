import fs from "fs";
let src=fs.readFileSync("Morgen_Nachricht.js","utf8");
const trackShape=new Function(src.match(/function trackShape[\s\S]*?\n\}\n/)[0]+";return trackShape")();
const Q='[out:json][timeout:25];(nwr(around:4000,48.1585,11.5330)[leisure=track];);out geom tags;';
for (const h of ["https://overpass.openstreetmap.fr/api/interpreter","https://overpass-api.de/api/interpreter","https://overpass.kumi.systems/api/interpreter","https://maps.mail.ru/osm/tools/overpass/api/interpreter"]) {
  try {
    let r=await fetch(h,{method:"POST",body:"data="+encodeURIComponent(Q),headers:{"Content-Type":"application/x-www-form-urlencoded"},signal:AbortSignal.timeout(40000)});
    let j=JSON.parse(await r.text()); if(!j.elements||!j.elements.length) continue;
    console.log("##### Server",h);
    for (let e of j.elements){let m=trackShape(e.geometry||[]);let g=e.geometry||(e.members||[]).filter(x=>x.role==="outer").flatMap(x=>x.geometry||[]);m=trackShape(g);console.log("BAHN",e.type,e.id,e.tags.name||"-",e.tags.sport||"ohne sport",e.tags.area||"",m.lap,"m rund",m.round.toFixed(2),m.lap>=190&&m.round>=0.5?"OK":"raus",(m.lat||0).toFixed(4),(m.lon||0).toFixed(4),"ringe",(e.members||[]).length,"geom",(g||[]).length)}
    break;
  } catch(e){console.log("FEHLER",h,String(e))}
}
