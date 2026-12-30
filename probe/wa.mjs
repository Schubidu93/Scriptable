const Q='[out:json][timeout:25];(nwr(around:8000,47.7900,9.8840)[name~"Roter Weiher"];);out center tags;';
for (const h of ["https://overpass.openstreetmap.fr/api/interpreter","https://overpass.kumi.systems/api/interpreter","https://overpass-api.de/api/interpreter"]) {
  try {
    let r=await fetch(h,{method:"POST",body:"data="+encodeURIComponent(Q),headers:{"Content-Type":"application/x-www-form-urlencoded"},signal:AbortSignal.timeout(40000)});
    let j=JSON.parse(await r.text()); if(!j.elements) continue;
    console.log("##### ",h,j.elements.length);
    for (let e of j.elements){let c=e.center||e; let g=await (await fetch(`https://nominatim.openstreetmap.org/reverse?format=json&zoom=14&lat=${c.lat}&lon=${c.lon}`,{headers:{"User-Agent":"scriptable-probe"}})).json().catch(()=>({})); console.log("SEE",e.type,e.id,c.lat,c.lon,JSON.stringify(e.tags),"|",g.display_name);}
    break;
  } catch(e){console.log("FEHLER",h,String(e))}
}
