const spots={Olympia:[48.1735,11.5460],ZHS_Nord:[48.1800,11.5490],Dante:[48.1682,11.5270],Sued:[48.1530,11.5500]};
for (const [k,[la,lo]] of Object.entries(spots)) {
 const Q=`[out:json][timeout:25];(nwr(around:350,${la},${lo})[leisure~"track|pitch|stadium|sports_centre"];nwr(around:350,${la},${lo})[sport~"athletics|running"];nwr(around:350,${la},${lo})[highway=raceway];);out tags center;`;
 for (const h of ["https://overpass.openstreetmap.fr/api/interpreter","https://overpass.kumi.systems/api/interpreter","https://overpass-api.de/api/interpreter"]) {
  try {
   let r=await fetch(h,{method:"POST",body:"data="+encodeURIComponent(Q),headers:{"Content-Type":"application/x-www-form-urlencoded"},signal:AbortSignal.timeout(40000)});
   let j=JSON.parse(await r.text()); if(!j.elements) continue;
   console.log("##### "+k, j.elements.length);
   for (let e of j.elements) console.log("ELEM",k,e.type,e.id,JSON.stringify(e.tags).slice(0,200));
   break;
  } catch(e){console.log("FEHLER",h,String(e))}
 }
}
