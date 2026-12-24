// Fetch OpenStreetMap data (ODbL) for Luxembourg City through Overpass.
import fs from 'node:fs';
const B='49.594,6.108,49.638,6.178';
const Q={
 buildings:`(way["building"](${B});relation["building"](${B});way["building:part"](${B});relation["building:part"](${B}););`,
 roads:`(way["highway"](${B});way["railway"~"^(rail|tram|funicular)$"](${B}););`,
 areas:`(way["natural"~"water|wood|scrub|cliff|grassland"](${B});relation["natural"~"water|wood"](${B});way["landuse"](${B});relation["landuse"](${B});way["leisure"~"park|garden|pitch|playground"](${B});relation["leisure"~"park|garden"](${B});way["waterway"](${B});way["barrier"~"city_wall|wall|retaining_wall|fence|hedge"](${B});way["historic"](${B});relation["historic"](${B});way["man_made"="bridge"](${B});way["place"="square"](${B}););`,
 points:`(node["natural"="tree"](${B});node["amenity"](${B});node["shop"](${B});node["highway"~"street_lamp|traffic_signals|bus_stop|crossing"](${B});node["railway"="tram_stop"](${B});node["tourism"](${B});node["historic"](${B});node["place"](${B}););`,
};
const EP=['https://overpass-api.de/api/interpreter','https://overpass.kumi.systems/api/interpreter'];
for(const [k,q] of Object.entries(Q)){
  let ok=false;
  for(let i=0;i<6&&!ok;i++){
    try{
      const r=await fetch(EP[i%2],{method:'POST',headers:{'content-type':'application/x-www-form-urlencoded','user-agent':'city-game-build/1.0'},body:'data='+encodeURIComponent(`[out:json][timeout:170];${q}out body geom;`)});
      const t=await r.text(); if(!r.ok||t[0]!=='{') throw new Error(r.status+' '+t.slice(0,150).replace(/\s+/g,' '));
      const n=JSON.parse(t).elements.length; fs.writeFileSync(`data/raw/${k}.json`,t); console.log(k,n,(t.length/1e6).toFixed(1)+'MB'); ok=true;
    }catch(e){console.log(k,'retry',e.message); await new Promise(r=>setTimeout(r,8000));}
  }
}
