import {test} from "node:test";
import assert from "node:assert/strict";
import {agrupar,consultar,tiendas} from "../src/catalogo.ts";
import {categoriaDe,ruta} from "../src/categorias.ts";
import {spawnSync} from "node:child_process";
import {mkdtempSync, writeFileSync, unlinkSync, rmdirSync} from "node:fs";
import {join} from "node:path";
import {tmpdir} from "node:os";

const producto=(id,precio,marca="Sol",nombre="Azúcar 1 kg")=>({id,precio,marca,nombre,categoria:"despensa",
  url:"https://example.org/"+id,disponibilidad:"disponible"});
const grupos=agrupar([[producto("a",1400),producto("b",700,"Sur","Leche 1 L")],
  [producto("c",910)], [{...producto("d",1),disponibilidad:"agotado"}]]);
const buscar=q=>consultar(grupos,new URLSearchParams(q));
test("Agrupa sin sumar agotados y conserva la oferta sin filtrar",()=>{
  const r=buscar("buscar=azucar&formato=g:1000&marca=sol");
  assert.equal(r.total,1);assert.equal(r.filas[0].precio,910);assert.equal(r.filas[0].diferencia,490);
  const filtrado=buscar("tiendas=hualpen&buscar=azucar").filas[0];
  assert.equal(filtrado.precio,1400);assert.equal(filtrado.completas[1].id,"c");
  assert.equal(buscar("tiendas=hualpen,collao&cobertura=ambos").total,1);
  assert.equal(buscar("tiendas=hualpen,collao,unimarc-web&cobertura=ambos").total,0);
});
test("Filtros, favoritos y orden por precio",()=>{
  assert.equal(buscar("orden=menor").filas[0].precio,700);
  assert.deepEqual(buscar("buscar=leche").marcas,["Sur"]);
  assert.equal(buscar("ids=c").total,1);assert.equal(buscar("ids=").total,0);
  assert.equal(buscar("categoria=carnes").total,0);
  assert.equal(buscar("tiendas=").total,0);
});
test("Paginar después de ordenar evita repeticiones",()=>{
  const datos=agrupar([Array.from({length:25},(_,i)=>producto(String(i),i+1,"A","Leche "+i+" ml"))]);
  const paginas=[1,2].map(n=>consultar(datos,new URLSearchParams("orden=mayor&pagina="+n)));
  assert.deepEqual(paginas.map(p=>p.filas.length),[24,1]);
  assert.equal(paginas[1].filas[0].precio,1);
});
test("Rutas conocidas, con despensa por defecto",()=>{
  assert.equal(categoriaDe([]),"despensa");
  assert.equal(ruta("santa-isabel","bebidas"),"botilleria");
  assert.throws(()=>categoriaDe(["--categoria=otro"]));
});
test("Fichas sintéticas de Líder y Tottus requieren precio CLP, dominio propio y stock",()=>{
  const dir=mkdtempSync(join(tmpdir(),"canasta-")), archivo=join(dir,"ficha.html");
  try{
    for(const [tienda,url] of [["lider","https://super.lider.cl/ip/ejemplo/1"],["tottus","https://www.tottus.cl/tottus-cl/product/1"]]){
      for(const [moneda,stock,precio,link,ok] of [["CLP","InStock",1230,url,true],["USD","InStock",1230,url,false],["CLP","OutOfStock",1230,url,false],["CLP","InStock",0,url,false],["CLP","InStock",1,"https://example.org/ip/1",false]]){
        const ficha={"@type":"Product",url:link,name:"Ejemplo 1 kg",offers:{price:precio,priceCurrency:moneda,availability:stock}};
        writeFileSync(archivo,'<script type="application/ld+json">'+JSON.stringify(ficha)+'</script>');
        const resultado=spawnSync(process.execPath,["dist/importar-web.js",tienda,"--html="+archivo],{encoding:"utf8"});
        assert.equal(resultado.status,ok?0:1,resultado.stderr);
      }
    }
  }finally{unlinkSync(archivo);rmdirSync(dir)}
});

import {diaChile} from "../src/dia.ts";
import {sugerir} from "../src/catalogo.ts";
test("El día de Santiago cambia a distinta hora UTC en verano e invierno",()=>{
  assert.equal(diaChile(new Date("2026-12-12T02:59:59Z")),"2026-12-11");
  assert.equal(diaChile(new Date("2026-12-12T03:00:00Z")),"2026-12-12");
  assert.equal(diaChile(new Date("2026-06-12T03:59:59Z")),"2026-06-11");
  assert.equal(diaChile(new Date("2026-06-12T04:00:00Z")),"2026-06-12");
});
test("Las sugerencias priorizan términos frecuentes sin duplicar acentos",()=>{
  const datos=["Arroz largo","Arroz grado 2","Galletas de arroz","Azúcar rubia","Azucar blanca"];
  assert.equal(sugerir(datos,"Arr")[0],"Arroz");
  assert.equal(sugerir(datos,"azu")[0],"Azúcar");
  assert.equal(sugerir(datos,"arroz gr")[0],"Arroz grado");
  assert.deepEqual(sugerir(datos,"zz"),[]);
  assert.deepEqual(buscar("buscar=az&tiendas=").sugerencias,[]);
});

test("El mismo producto conserva precios independientes para retiro y web",()=>{
  const datos=agrupar(tiendas.map(([origen])=>origen==="hualpen"?[producto("a",1100)]:
    origen==="jumbo-web"?[{...producto("a",990),disponibilidad:"publicado"}]:[]));
  assert.equal(datos.length,1);
  const precio=tiendas=>consultar(datos,new URLSearchParams({tiendas})).filas[0].precio;
  assert.equal(precio("hualpen"),1100);
  assert.equal(precio("jumbo-web"),990);
});
