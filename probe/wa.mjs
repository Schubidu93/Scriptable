const la=47.7900,lo=9.8840;
const Q=`[out:json][timeout:25];(nwr(around:30000,${la},${lo})[craft=brewery][name];nwr(around:30000,${la},${lo})[microbrewery=yes][name];nwr(around:30000,${la},${lo})[industrial=brewery][name];);out center tags;`;
const d=(a,b,c,e)=>{const R=6371,x=(c-a)*Math.PI/180,y=(e-b)*Math.PI/180;const h=Math.sin(x/2)**2+Math.cos(a*Math.PI/180)*Math.cos(c*Math.PI/180)*Math.sin(y/2)**2;return 2*R*Math.asin(Math.sqrt(h))};
for (const h of ["https://overpass.openstreetmap.fr/api/interpreter","https://overpass.kumi.systems/api/interpreter","https://overpass-api.de/api/interpreter"]) {
  try {
    let r=await fetch(h,{method:"POST",body:"data="+encodeURIComponent(Q),headers:{"Content-Type":"application/x-www-form-urlencoded"},signal:AbortSignal.timeout(40000)});
    let j=JSON.parse(await r.text()); if(!j.elements) continue;
    console.log("##### ",j.elements.length);
    let list=j.elements.map(e=>{let c=e.center||e;return [d(la,lo,c.lat,c.lon),e]}).sort((a,b)=>a[0]-b[0]).slice(0,15);
    for (let [k,e] of list) console.log("BR",k.toFixed(1),JSON.stringify(e.tags).slice(0,260));
    break;
  } catch(e){console.log("FEHLER",h,String(e))}
}
