// node --import tsx pruebas/cobertura.mjs [copia-publica.gz]
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {gunzipSync} from "node:zlib";
import {agrupar,tiendas} from "../src/catalogo.ts";
import {normalizar} from "../src/busqueda.ts";
const archivo=process.argv[2];
const gzip=archivo?readFileSync(archivo):await (await fetch("https://canasta-biobio.onrender.com/api/descarga")).arrayBuffer();
const [meta,...bloques]=gunzipSync(gzip).toString().trim().split("\n").map(l=>JSON.parse(l));
const antes=bloques.flat();
assert.ok(!meta.muestra&&meta.total===antes.length&&meta.version===1);
assert.deepEqual(meta.tiendas,tiendas);
const fuentes=tiendas.map((_,i)=>antes.map(g=>g.ofertas[i]).filter(Boolean));
const despues=agrupar(fuentes);
const original=new Map(antes.flatMap(g=>g.ofertas.filter(Boolean).map(p=>[p.id,g])));
const firmas=lista=>lista.flatMap(g=>g.ofertas.flatMap((p,i)=>p?[JSON.stringify([i,p.id,p.precio,p.observadoEn,p.variantes])]:[])).sort();
assert.deepEqual(firmas(despues),firmas(antes));
const contar=g=>g.ofertas.filter(p=>p&&p.antiguedad===0&&p.precio>0&&["disponible","publicado"].includes(p.disponibilidad)).length;
function resumen(lista){
  const cantidades=lista.map(contar);
  return {tarjetas:lista.length,comparables:cantidades.filter(k=>k>=2).length,
    tresOMas:cantidades.filter(k=>k>=3).length,cinco:cantidades.filter(k=>k===5).length,
    pares:cantidades.reduce((s,k)=>s+k*(k-1)/2,0)};
}
let uniones=0,nuevos=0,ampliados=0,anterioresRepetidos=0;
for(const g of despues){
  const ofertas=g.ofertas.filter(Boolean);
  const partes=[...new Set(ofertas.map(p=>original.get(p.id)))];
  for(const a of partes)assert.ok(a.ofertas.every((p,i)=>!p||g.ofertas[i]?.id===p.id),"Comparación anterior dividida");
  if(partes.length===1)continue;
  uniones++;
  assert.ok(g.formato&&partes.every(a=>a.formato===g.formato));
  assert.ok(ofertas.every(p=>p.marca&&normalizar(p.marca)===normalizar(ofertas[0].marca)));
  const previas=partes.map(contar).filter(k=>k>=2);
  if(contar(g)>=2&&!previas.length)nuevos++;
  if(previas.length&&contar(g)>Math.max(...previas))ampliados++;
  anterioresRepetidos+=Math.max(0,previas.length-1);
}
console.table({antes:resumen(antes),despues:resumen(despues)});
console.log({dia:meta.dia,uniones,nuevos,ampliados,anterioresRepetidos});
