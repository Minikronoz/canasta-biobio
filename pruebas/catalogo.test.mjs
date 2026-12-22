import {evaluarPrecio} from "../src/detector.ts";
import {runInNewContext} from "node:vm";
import {test} from "node:test";
import assert from "node:assert/strict";
import {agrupar,consultar,destacados,paginaDestacada,tiendas} from "../src/catalogo.ts";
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
  const filtrado=buscar("tiendas=jumbo-web&buscar=azucar").filas[0];
  assert.equal(filtrado.precio,1400);assert.equal(filtrado.completas[1].id,"c");
  assert.equal(buscar("tiendas=jumbo-web,santa-isabel-web&cobertura=ambos").total,1);
  assert.equal(buscar("tiendas=jumbo-web,santa-isabel-web,unimarc-web&cobertura=ambos").total,0);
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



import {extraer} from "../src/listado-web.ts";
test("Tottus separa oferta, precio anterior y precio por kilo",()=>{
  const ficha='<a class="pod" href="/tottus-cl/articulo/123/arroz/456?promocion=1"><span class="pod-title">Marca</span><span class="pod-subTitle">Arroz 1 kg</span>Por Tottus<div class="prices-0">$ 1.250 UN ($ 1.250 por KG)</div><div class="prices-1">$ 1.600 UN</div><button class="add-to-cart-button"></button></a>';
  const leer=s=>extraer("tottus",s,1).items;
  assert.equal(leer(ficha)[0].offers.price,1250);
  assert.equal(leer(ficha)[0].url,"https://www.tottus.cl/tottus-cl/articulo/123/arroz/456");
  for(const invalida of [ficha.replace("<button","<button disabled"),ficha.replace("Por Tottus","Agotado"),ficha.replace("1.250 UN","1.250 KG"),ficha.replace('href="/','href="https://example.org/')])assert.equal(leer(invalida).length,0);
});
test("Líder solo acepta el precio actual con opción de compra",()=>{
  const card='<div><a href="/ip/arroz/123">Arroz 1 kg</a><span>precio actual $1.890</span> <span>$4.000/Kilo</span><button>Agregar</button></div>';
  assert.equal(extraer("lider",card,1).items[0].offers.price,1890);
  assert.equal(extraer("lider","<title>Robot or human?</title>",1).items.length,0);
});

import {mkdirSync,readFileSync,rmSync} from "node:fs";
import {resolve} from "node:path";
test("Lote local sin red: deduplicar y rechazar conflictos, bloqueos y cambios posteriores",()=>{
  const cwd=mkdtempSync(join(tmpdir(),"canasta-local-"));
  const dir=join(cwd,".muestras","capturas","lider","2026-01-01");
  const run=(...args)=>spawnSync(process.execPath,[resolve("dist/catalogo-local.js"),"lider","2026-01-01",...args],
    {cwd,encoding:"utf8",env:{...process.env,MONGODB_URI:""}});
  const html='<div><a href="https://www.lider.cl/ip/arroz/123?ref=1">Arroz 1 kg</a><span>precio actual $1.890</span> <button>Agregar</button></div>';
  try{
    mkdirSync(dir,{recursive:true});
    writeFileSync(join(dir,"1.html"),html);
    const file=join(dir,"2.html");
    writeFileSync(file,html.replace("ref=1","ref=2"));
    const r=run();
    assert.equal(r.status,0,r.stderr);
    const rev=JSON.parse(readFileSync(join(dir,"revision.json"),"utf8"));
    assert.equal(rev.unicas,1);assert.equal(rev.duplicadas,1);
    assert.equal(rev.productos[0].precioCLP,1890);
    assert.equal(rev.productos[0].url,"https://www.lider.cl/ip/arroz/123");
    const guardar="--guardar="+rev.codigo;
    assert.match(run(guardar).stderr,/Falta MONGODB_URI/);
    writeFileSync(file,html+" ");
    assert.match(run(guardar).stderr,/cambiaron/);
    writeFileSync(file,html.replace("1.890","1.990"));
    assert.match(run().stderr,/contradictorios/);
    writeFileSync(file,"<title>Robot or human?</title>"+html);
    assert.match(run().stderr,/verificación/);
  }finally{rmSync(cwd,{recursive:true,force:true})}
});

test("Cabeceras defensivas y estado sin secretos",async()=>{
  const {spawn}=await import("node:child_process");
  const {once}=await import("node:events");
  const cwd=mkdtempSync(join(tmpdir(),"canasta-http-"));
  const servidor=spawn(process.execPath,[resolve("dist/server.js")],{cwd,env:{...process.env,PORT:"0",MONGODB_URI:"",RENDER:"true"}});
  try{
    const [linea]=await once(servidor.stdout,"data",{signal:AbortSignal.timeout(10000)});
    const port=String(linea).match(/localhost:(\d+)/)?.[1];
    assert.ok(Number(port)>0);
    const r=await fetch("http://127.0.0.1:"+port+"/api/estado");
    assert.equal(r.status,200);
    assert.equal(r.headers.get("x-powered-by"),null);
    assert.equal(r.headers.get("x-content-type-options"),"nosniff");
    assert.match(r.headers.get("content-security-policy"),/frame-ancestors 'none'/);
    assert.equal(r.headers.get("referrer-policy"),"no-referrer");
    assert.match(r.headers.get("strict-transport-security"),/max-age=/);
    assert.deepEqual(Object.keys(await r.json()).sort(),["estado","proyecto","region"]);
  }finally{servidor.kill();await once(servidor,"exit");rmdirSync(cwd)}
});

import {perfilValido} from "../src/permisos.ts";
test("Cada servicio requiere su propia identidad y un único rol limitado",()=>{
  const info=(user,role,db="canasta_biobio")=>({authenticatedUsers:[{user}],authenticatedUserRoles:[{db,role}]});
  for(const [perfil,user,rol] of [["local","canasta_local","readWrite"],["actions","canasta_actions","readWrite"],["render","canasta_render_lectura","read"]]){
    assert.ok(perfilValido(info(user,rol),perfil));
    assert.ok(!perfilValido(info(user,rol,"otra"),perfil));
    assert.ok(!perfilValido(info(user,"atlasAdmin","admin"),perfil));
    const extra=info(user,rol);
    extra.authenticatedUserRoles.push({db:"admin",role:"atlasAdmin"});
    assert.ok(!perfilValido(extra,perfil));
  }
  assert.ok(!perfilValido(info("canasta_local","readWrite"),"actions"));
  assert.ok(!perfilValido(info("canasta_render_lectura","readWrite"),"render"));
  assert.ok(!perfilValido(undefined,"render"));
});

test("La API limita por cliente, conserva el monitoreo y distingue consultas costosas",async()=>{
  const {spawn}=await import("node:child_process");
  const {once}=await import("node:events");
  const cwd=mkdtempSync(join(tmpdir(),"canasta-limites-"));
  const servidor=spawn(process.execPath,[resolve("dist/server.js")],{cwd,env:{...process.env,PORT:"0",MONGODB_URI:"",RENDER:"true"}});
  try{
    const [linea]=await once(servidor.stdout,"data",{signal:AbortSignal.timeout(10000)});
    const port=String(linea).match(/localhost:(\d+)/)?.[1];
    const pedir=async(path,ip="192.0.2.1")=>{
      const r=await fetch("http://127.0.0.1:"+port+path,{headers:{"X-Forwarded-For":ip}});
      await r.text();
      return r;
    };
    const lista="/api/productos?origen=invalido";
    for(let i=0;i<15;i++)assert.equal((await pedir(lista)).status,400);
    const espera=await pedir("/api/referencia");
    assert.equal(espera.status,429);
    assert.ok(Number(espera.headers.get("retry-after"))>0);
    assert.equal((await pedir(lista,"192.0.2.2")).status,400);
    const consulta="/api/catalogo?ids=invalido";
    for(let i=16;i<120;i++)assert.equal((await pedir(consulta)).status,400);
    assert.equal((await pedir(consulta)).status,429);
    assert.equal((await pedir("/api/estado")).status,200);
    assert.equal((await pedir(consulta,"192.0.2.2")).status,400);
  }finally{servidor.kill();await once(servidor,"exit");rmdirSync(cwd)}
});

const lectura=(id,precio,antes,extra={})=>({...producto(id,precio),observadoEn:"2026-12-12",
  anterior:{dia:"2026-12-11",precio:antes},...extra});
test("Distingue el mayor descenso por producto del ahorro entre cadenas",()=>{
  const d=destacados(agrupar([[lectura("a",1000,1100)],[lectura("b",1200,1900)]]));
  assert.deepEqual(d.bajadas.map(x=>[x.i,x.diferencia]),[[1,700]]);
  assert.deepEqual(d.ahorros.map(x=>[x.i,x.otra,x.diferencia]),[[0,1,200]]);
});
test("Descarta agotados, muestras, fechas incompatibles",()=>{
  const d=destacados(agrupar([[lectura("a",1000,1000)],[lectura("b",800,1800,{disponibilidad:"agotado"})],
    [lectura("c",300,600,{observadoEn:"2026-12-11"})],[lectura("d",100,200,{muestra:true})]]));
  assert.deepEqual(d,{bajadas:[],ahorros:[]});
});
test("Compara Jumbo y Alvi como supermercados web distintos",()=>{
  const d=destacados(agrupar(tiendas.map(([o])=>o==="jumbo-web"?[lectura("a",1000,1000)]:o==="alvi-web"?[lectura("e",800,700,{disponibilidad:"publicado"})]:[])));
  assert.deepEqual(d.ahorros.map(a=>a.diferencia),[200]);
});
test("Ordena las tres mayores bajadas en pesos sin inventar historial",()=>{
  const d=destacados(agrupar([[null,300,800,500,700].map((n,i)=>lectura(String(i),100,n,{nombre:"Pan "+i+" kg"}))]));
  assert.deepEqual(d.bajadas.map(b=>b.diferencia),[700,600,400]);
});

test("Selecciona el mayor cambio de la tienda elegida antes de limitar resultados",()=>{
  const g=agrupar([[lectura("a",900,1500)],[lectura("b",1100,1200)],[lectura("c",1300,1400)]]);
  const lista=tipo=>paginaDestacada(g,tipo,"despensa","santa-isabel-web",1).items;
  assert.deepEqual(lista("bajadas").map(x=>[x.i,x.diferencia]),[[1,100]]);
  assert.deepEqual(lista("ahorros").map(x=>[x.i,x.otra,x.diferencia]),[[1,2,200]]);
  for(const tipo of ["bajadas","ahorros"]){
    const item=lista(tipo)[0];
    assert.equal(item.p.id,"b");
    assert.deepEqual(item.completas.map(p=>p.id),["a","b","c"]);
  }
  assert.equal(paginaDestacada(g,"ahorros","","unimarc-web",1).total,0);
  assert.equal(paginaDestacada(g,"bajadas","carnes","santa-isabel-web",1).total,0);
});
test("Amplía los tres destacados sin repetir productos entre páginas",()=>{
  const g=agrupar([Array.from({length:15},(_,i)=>lectura(String(i),500,600+i,{nombre:"Pan "+i+" kg"}))]);
  const pag=n=>paginaDestacada(g,"bajadas","","",n);
  assert.deepEqual(pag(1).items.slice(0,3),destacados(g).bajadas);
  assert.equal(pag(1).total,15);
  assert.equal(pag(2).items.length,3);
  assert.equal(new Set([...pag(1).items,...pag(2).items].map(x=>x.p.id)).size,15);
});

test("Cervezas conserva Bebidas y distingue packs por volumen y cantidad",()=>{
  const bebida=(nombre,precio)=>({...producto(nombre,precio,"Sol",nombre),url:"https://example.org/cerveza",categoria:"bebidas"});
  const g=agrupar([[bebida("Pack 6 un. Cerveza Sol Lager 4.5° 330 cc",3960),
    bebida("Cerveza Sol 500 ml",1200),bebida("Infusión sabor cerveza 1 L",500),
    bebida("Pack Cerveza Sol botella 12 un de 330 cc",9900),
    bebida("Cerveza Sol 4x330 cc",3960),bebida("Pack cerveza 350 cc",1500)]]);
  const r=consultar(g,new URLSearchParams("categoria=cervezas&orden=litro"));
  assert.equal(r.total,5);
  assert.equal(consultar(g,new URLSearchParams("categoria=bebidas")).total,6);
  assert.deepEqual(r.filas.map(f=>f.producto.precioLitro),[2000,2400,2500,3000,null]);
  assert.equal(r.filas[0].formato,"envase:6:330");
  assert.equal(consultar(g,new URLSearchParams("categoria=cervezas&formato=envase:12:330")).total,1);
});
test("Los listados de quesos y cecinas usan rutas propias de cada cadena",()=>{
  assert.equal(ruta("unimarc","cecinas"),"quesos-y-fiambres/fiambres-y-embutidos");
  assert.equal(ruta("jumbo","cecinas"),"quesos-y-fiambres/fiambres");
  assert.equal(ruta("santa-isabel","quesos"),"quesos-y-fiambres/quesos");
});

test("Un precio de referencia equivocado no altera el orden de los packs",()=>{
  const p={...producto("a",4990,"Sol","Pack 6 un. Cerveza Sol 330 cc"),categoria:"bebidas",precioLitro:1260,precioLitroPublicado:1260};
  const grupos=agrupar([[p,{...p,id:"b",nombre:p.nombre+" + 2 vasos 580 ml"}]]);
  assert.equal(grupos[0].ofertas[0].precioLitro,2520);
  assert.equal(grupos[0].ofertas[0].precioLitroPublicado,null);
  assert.equal(grupos[1].ofertas[0].precioLitro,null);
});

const pinta=(id,nombre,precio,antes)=>({...lectura(id,precio,antes),nombre,categoria:"bebidas"});
const cervezas=agrupar([[
  pinta("ip","Cerveza IPA lata 6.5° 473 cc",1800,2100),
  pinta("lg","Pack 6 un. Cerveza Lager sin alcohol 330 cc",6000,6000),
  pinta("xx","Cerveza botella 330 cc",1400,1400)],
  [pinta("ip2","Cerveza IPA lata 6.5° 473 cc",1900,1800)]]);
const consultaCerveza=q=>consultar(cervezas,new URLSearchParams("categoria=cervezas&"+q));
test("La sección combina estilo, graduación, envase y tamaño sin inferir datos ausentes",()=>{
  assert.equal(consultaCerveza("estilo=ipa&alcohol=alta&envase=lata&pack=1").total,1);
  assert.equal(consultaCerveza("envase=botella&alcohol=sin").total,0);
  assert.equal(consultaCerveza("alcohol=sin&pack=6").total,1);
  assert.deepEqual(consultaCerveza("orden=unidad").filas.map(f=>f.unidad),[1000,1400,1800]);
  assert.equal(consultar(cervezas,new URLSearchParams("categoria=bebidas&estilo=ipa")).total,3);
});
test("La rebaja se verifica solo en los canales seleccionados",()=>{
  assert.equal(consultaCerveza("rebaja=1&tiendas=jumbo-web").total,1);
  assert.equal(consultaCerveza("rebaja=1&tiendas=santa-isabel-web").total,0);
});

test("Bebidas separa familias y combina filtros sin atribuir azúcar ni gas desconocidos",()=>{
  const lista=agrupar([[
    pinta("a","Pack 6 un. Bebida Zero Lata 350 ml",4200,4800),
    pinta("b","Agua mineral sin gas botella no retornable 1 L",750,750),
    pinta("c","Jugo sin azúcar añadida 1 L",1200,1200),
    pinta("d","Cóctel sin azúcar 750 ml",6000,6500),
    pinta("e","Cerveza sin alcohol 330 ml",950,950),
    pinta("f","Pack 2 un. Bebida retornable 3 L",3600,3600),
    pinta("g","Bebida energética Light 250 ml",900,900)
  ]]);
  const buscar=q=>consultar(lista,new URLSearchParams("categoria=refrescos&"+q));
  assert.equal(buscar("").total,5);
  assert.equal(buscar("tipo=agua&gas=sin&retorno=desechable").total,1);
  assert.equal(buscar("tipo=energia&azucar=light").total,1);
  assert.equal(buscar("azucar=sin").total,1);
  assert.equal(buscar("retorno=retornable").filas[0].producto.precioLitro,600);
  const pack=buscar("tipo=bebida&envase=lata&pack=6&rebaja=1&orden=unidad").filas[0];
  assert.equal(pack.unidad,700);
  assert.equal(pack.producto.precioLitro,2000);
  assert.equal(consultar(lista,new URLSearchParams("categoria=botilleria")).total,1);
});

const fresco=(categoria,nombre,precio=1200)=>({...pinta(nombre,nombre,precio,precio+100),categoria});
const seccion=(categoria,nombres,q="")=>consultar(agrupar([nombres.map(n=>fresco(categoria,n))]),new URLSearchParams("categoria="+categoria+"&"+q));
test("Lácteos separa masa y volumen y suma las cajas y packs explícitos",()=>{
  const nombres=["Pack 12 un. Leche Semidescremada Sin Lactosa 1 L","Yoghurt 4x125 g","Leche 6 un de 200 ml","Leche en polvo 400 g","Caja 12 un. Leche Entera 1 L"];
  assert.deepEqual(seccion("lacteos",nombres,"orden=litro").filas.map(f=>f.litro),[100,100,1000]);
  assert.deepEqual(seccion("lacteos",nombres,"orden=kilo").filas.map(f=>f.kilo),[2400,3000]);
  assert.equal(seccion("lacteos",nombres,"tipo=leche&grasa=semi&lactosa=sin").total,1);
});
test("Quesos permite filtrar por corte y venta sin asumir peso a granel",()=>{
  const nombres=["Queso Gouda Laminado Granel","Queso Gauda Laminado 150 gr","Queso trozo 200 g + 50 g","Queso mantecoso 0,5 kg","Queso pack 250 g"];
  assert.equal(seccion("quesos",nombres,"tipo=gauda&corte=laminado&venta=granel").filas[0].producto.precioKilo,null);
  assert.deepEqual(seccion("quesos",nombres,"orden=kilo").filas.map(f=>f.kilo),[2400,8000]);
});
test("Cecinas usa el peso neto del paquete y el precio de la tienda elegida",()=>{
  const a=fresco("cecinas","Salchicha de pollo ahumada 10 un 500 g",2500);
  const r=consultar(agrupar([[a],[{...a,id:"otro",precio:1990}]]),new URLSearchParams("categoria=cecinas&tipo=salchicha&carne=pollo&preparacion=ahumado&tiendas=santa-isabel-web&orden=kilo"));
  assert.equal(r.filas[0].kilo,3980);
  assert.equal(r.filas[0].completas[0].precioKilo,5000);
});

test("Los productos ajenos al pasillo siguen disponibles en Todo",()=>{
  const g=agrupar([[fresco("quesos","Mayonesa vegana 630 g"),fresco("quesos","Set 4 cuchillos de queso"),fresco("lacteos","Espumador de leche"),fresco("cecinas","Endulzante 180 ml")]]);
  for(const c of ["lacteos","quesos","cecinas"])assert.equal(consultar(g,new URLSearchParams("categoria="+c)).total,0);
  assert.equal(consultar(g,new URLSearchParams()).total,4);
});

test("Carnes combina especie, corte y conservación sin inventar el peso a granel",()=>{
  const a=["Pechuga de pollo congelada 800 g","Pechuga de pavo kg","Lomo vacuno 1 kg aprox.","Camarón 500 g","Salmón filete 250 g"];
  assert.equal(seccion("carnes",a,"tipo=pollo&corte=pechuga&conservacion=congelado&orden=kilo").filas[0].kilo,1500);
  assert.equal(seccion("carnes",a,"orden=kilo").total,3);
  assert.equal(seccion("carnes",a,"tipo=mariscos").total,1);
  assert.equal(seccion("carnes",a,"tipo=pescado").total,1);
});
test("Limpieza separa unidades, kilos y litros incluso con dimensiones y concentrados",()=>{
  const a=["Bolsas de basura 50 x 70 cm 10 un.","Cloro líquido 2 kg","Detergente líquido concentrado Doypack 1,5 L","Papel higiénico 50 m 12 rollos","Pack 2 x 10 un"];
  assert.deepEqual(seccion("limpieza",a,"orden=unidad").filas.map(f=>f.unidad),[100,120]);
  assert.equal(seccion("limpieza",a,"orden=kilo").filas[0].kilo,600);
  assert.equal(seccion("limpieza",a,"tipo=detergente&presentacion=liquido&concentracion=concentrado&recarga=si&orden=litro").filas[0].litro,800);
});
test("Congelados distingue volumen, peso por porción y peso neto total",()=>{
  const a=["Helado 1.5 L","Pack Helado 4 un de 60 g","Hamburguesa de vacuno 10 un bolsa 900 g","Papas pre fritas 2 kg"];
  assert.equal(seccion("congelados",a,"tipo=helados&orden=litro").filas[0].litro,800);
  assert.equal(seccion("congelados",a,"tipo=helados&presentacion=pack&orden=kilo").filas[0].kilo,5000);
  assert.equal(seccion("congelados",a,"tipo=hamburguesas&orden=kilo").filas[0].kilo,1333);
  assert.equal(seccion("congelados",a,"preparacion=prefrito").total,1);
});

test("Carnes distingue el calibre de los camarones del peso y excluye accesorios",()=>{
  const nombres=["Camarón 8/12 kg","Camarón 16/20 500 g","Carbón premium 2.5 kg","Afilador de cuchillo"];
  assert.equal(seccion("carnes",nombres).total,2);
  assert.deepEqual(seccion("carnes",nombres,"orden=kilo").filas.map(f=>f.kilo),[2400]);
});
test("El filtro de un mismo artículo se adapta al pasillo de cada cadena",()=>{
  const a=fresco("carnes","Salmón congelado 500 g");
  const g=agrupar([[a],[{...a,id:"otra",categoria:"congelados"}]]);
  assert.equal(consultar(g,new URLSearchParams("categoria=congelados&tipo=mar")).total,1);
  assert.equal(consultar(g,new URLSearchParams("categoria=carnes&tipo=pescado")).total,1);
});

// Ejecutar el mismo código clásico que carga el navegador sin crear un DOM.
const planificar = runInNewContext(readFileSync(new URL("../public/canasta.js",import.meta.url),"utf8")+"\nplanificarCompra");
const canalesPlan = ["Local A","Local B","Web C"].map((tienda,i)=>({tienda,i,web:i===2}));
const calcularPlan=(filas,limite=2,canales=canalesPlan)=>planificar(filas.map((costos,i)=>({nombre:"Producto "+i,cantidad:1,costos})),canales,limite);
test("La canasta óptima compara todos los pares y la referencia completa más barata",()=>{
  const costos=[[100,500,300],[300,100,500],[500,300,100]];
  const par=calcularPlan(costos);
  assert.equal(par.mejor.total,500);
  assert.equal(par.individual.total,900);
  assert.equal(par.mejor.webs,0);
  assert.equal(par.mejor.tiendas.reduce((s,c)=>s+c.subtotal,0),500);
  assert.equal(calcularPlan(costos,3).mejor.total,300);
});
test("Una opción incompleta no genera ahorro ni se ofrece como compra completa",()=>{
  const costos=[[100,null,null],[null,200,null],[null,null,300]];
  assert.equal(calcularPlan(costos).mejor,null);
  const todo=calcularPlan(costos,3);
  assert.equal(todo.individual,null);
  assert.equal(todo.mejor.total,600);
  const local=calcularPlan(costos,2,canalesPlan.slice(0,2));
  assert.equal(local.faltantes[0].nombre,"Producto 2");
  assert.ok(!local.mejor);
});
test("A igual precio se prefiere una sola tienda y luego el retiro",()=>{
  const r=calcularPlan([[100,100,100],[null,200,200]]);
  assert.equal(r.mejor.tiendas.length,1);
  assert.equal(r.mejor.tiendas[0].tienda,"Local B");
  assert.equal(r.individual.total,300);
});

const ventanaLista={};
const {costosVigentes,textoAlcance}=runInNewContext(readFileSync(new URL("../public/canasta.js",import.meta.url),"utf8")+"\n({costosVigentes,textoAlcance})",
  {window:ventanaLista,publicadoConPrecio:p=>["disponible","publicado"].includes(p?.disponibilidad)&&Number.isFinite(p.precio)});
const lecturaLista=(precio,antiguedad,disponibilidad="publicado")=>({precio,antiguedad,disponibilidad});
const plano=x=>JSON.parse(JSON.stringify(x));
test("Un precio de ayer completa la lista solo si ninguna tienda tiene el de hoy",()=>{
  const vigentes=(ofertas,n=1)=>plano(costosVigentes(ofertas,canalesPlan,n));
  assert.deepEqual(vigentes([lecturaLista(900,1),lecturaLista(1000,0),null],2),{costos:[null,2000,null],ayer:false});
  assert.deepEqual(vigentes([lecturaLista(900,1),null,lecturaLista(800,2)],2),{costos:[1800,null,null],ayer:true});
  assert.deepEqual(vigentes([lecturaLista(900,1),lecturaLista(1000,0,"agotado"),null]),{costos:[900,null,null],ayer:true});
  assert.deepEqual(vigentes([lecturaLista(900,2),lecturaLista(0,1),null]),{costos:[null,null,null],ayer:false});
  // Un canal inactivo no aporta precios ni bloquea el de ayer.
  assert.deepEqual(plano(costosVigentes([lecturaLista(900,1),null,lecturaLista(700,0)],canalesPlan.slice(0,2),1)),{costos:[900,null,null],ayer:true});
});
test("La recomendación combina productos de hoy y de ayer e identifica cuáles son",()=>{
  const lineas=[["Huevos",[lecturaLista(4390,1),null,null]],["Bebida",[lecturaLista(2500,0),lecturaLista(2000,0),null]]]
    .map(([nombre,ofertas])=>({nombre,cantidad:1,...costosVigentes(ofertas,canalesPlan,1)}));
  const {mejor}=planificar(lineas,canalesPlan,2);
  assert.equal(mejor.total,6390);
  assert.deepEqual(plano(mejor.tiendas.flatMap(t=>t.productos.map(p=>[t.tienda,p.nombre,p.ayer]))),[["Local A","Huevos",true],["Local B","Bebida",false]]);
  assert.match(textoAlcance(lineas),/Incluye 1 precio de ayer/);
  assert.equal(textoAlcance(lineas.slice(1)),"Solo sumamos precios web de hoy.");
  assert.match(textoAlcance(lineas.slice(0,1)),/^Estimación con precios web de ayer/);
  ventanaLista.copiaLocal="20-12-2026";
  assert.equal(textoAlcance(lineas),"Estimación con la copia del 20-12-2026. Incluye 1 precio anterior a la copia. Confirma los precios en tienda.");
  delete ventanaLista.copiaLocal;
});

test("El detector usa los 30 días anteriores, sin el día evaluado ni días sin precio",()=>{
  const dia="2026-12-14";
  const serie=[{dia,precio:600},{dia:"2026-11-13",precio:100},{dia:"2026-11-14",precio:900},
    {dia:"2026-12-11",precio:1100},{dia:"2026-12-12",precio:0}];
  assert.deepEqual(evaluarPrecio(dia,dia,600,100,serie),{estado:"bajo",dias:2,promedio:1000,minimo:100,variacion:-40});
  assert.equal(evaluarPrecio(dia,dia,600,600,serie).estado,"minimo");
  assert.equal(evaluarPrecio(dia,dia,600,600,serie.slice(3)).estado,"insuficiente");
  assert.equal(evaluarPrecio(dia,"2026-12-11",600,600,serie).estado,"antiguo");
  assert.equal(evaluarPrecio(dia,dia,null,600,serie),null);
});
test("El mínimo constante no se promociona y el umbral del 5% se aplica en ambas direcciones",()=>{
  const evaluar=precio=>evaluarPrecio("2026-12-14","2026-12-13",precio,Math.min(1000,precio),
    [{dia:"2026-12-10",precio:1000},{dia:"2026-12-11",precio:1000}]).estado;
  assert.deepEqual([950,951,1000,1049,1050].map(evaluar),["minimo","habitual","habitual","habitual","alto"]);
});
test("El detector aplica el filtro por tienda y conserva el resto de precios para la canasta",()=>{
  const a={...producto("a",950),detector:{estado:"minimo",variacion:-5}};
  const b={...producto("b",800),detector:{estado:"alto",variacion:12}};
  const otro={...producto("c",1200,"Sol","Harina 1 kg"),detector:{estado:"bajo",variacion:-20}};
  const g=agrupar([[a,otro],[b]]);
  const ofertas=consultar(g,new URLSearchParams("detector=ofertas&orden=descuento"));
  assert.deepEqual(ofertas.filas.map(f=>f.precio),[1200,950]);
  assert.equal(ofertas.filas[1].completas[1].precio,800);
  assert.equal(consultar(g,new URLSearchParams("detector=ofertas&tiendas=santa-isabel-web")).total,0);
  assert.equal(consultar(g,new URLSearchParams("detector=alto&tiendas=santa-isabel-web")).total,1);
});

test("El orden por baja coincide con la oferta visible más barata y resuelve empates",()=>{
  const oferta=(id,precio,nombre,variacion)=>({...producto(id,precio,"Sol",nombre),detector:{estado:"minimo",variacion}});
  const g=agrupar([[oferta("a",900,"Pan 1 kg",-10),oferta("b",1000,"Harina 1 kg",-20)],
    [oferta("c",1200,"Pan 1 kg",-50),oferta("d",1000,"Harina 1 kg",-25)]]);
  const r=consultar(g,new URLSearchParams("orden=descuento&detector=ofertas"));
  assert.deepEqual(r.filas.map(f=>f.descuento),[25,10]);
});

const utilidadesLista=runInNewContext(readFileSync(new URL("../public/lista.js",import.meta.url),"utf8")+
  "\n({leerPresupuesto,textoParaCompartir})",{moneda:new Intl.NumberFormat("es-CL",{style:"currency",currency:"CLP"})});
test("Presupuesto opcional en pesos chilenos sin confundir decimales",()=>{
  const {leerPresupuesto}=utilidadesLista;
  assert.equal(leerPresupuesto(""),null);
  for(const valor of ["25000","25.000","$ 25.000"])assert.equal(leerPresupuesto(valor),25000);
  for(const valor of ["0","1.2","25,99","-500","a","9007199254740992"])assert(Number.isNaN(leerPresupuesto(valor)));
});
test("La lista compartida incluye cantidades, tiendas y estimación sin presupuesto",()=>{
  const texto=utilidadesLista.textoParaCompartir({fecha:"14 dic",presupuesto:99999,total:2100,
    grupos:[{tienda:"Jumbo Hualpén",subtotal:2100,productos:[{nombre:"Leche",cantidad:2,costo:2100}]}],nota:"Precios referenciales"});
  assert.match(texto,/Jumbo Hualpén/);assert.match(texto,/2 × Leche/);assert.match(texto,/Gasto estimado · \$2\.100/);
  assert.doesNotMatch(texto,/99|presupuesto/i);
});
test("Una lista incompleta se comparte sin inventar un precio",()=>{
  const texto=utilidadesLista.textoParaCompartir({fecha:"14 dic",grupos:[{tienda:"Productos",productos:[{nombre:"Queso",cantidad:1}]}],nota:"Precios referenciales"});
  assert.match(texto,/1 × Queso/);assert.match(texto,/Sin estimación completa/);assert.doesNotMatch(texto,/\$|undefined/);
});

test("La búsqueda unifica medidas, acentos y guiones y evita coincidencias parciales",()=>{
  const nombres=["Arroz Tucapel 1kg","Arroz Sol 1000 g","Arroz Sur 1 kg","Arroz Sol 1.5 kg","Leche sin lactosa 1000 ml","Coca-Cola 1 L","Aceituna sin carozo"];
  const datos=agrupar([nombres.map((n,i)=>producto(String(i),1500,"Marca",n))]);
  const busca=buscar=>consultar(datos,new URLSearchParams({buscar}));
  for(const q of ["arroz 1 kg","arroz 1kg","arroz 1000g","aroz 1 kg"])assert.equal(busca(q).total,3);
  assert.equal(busca("leche sin lactosa 1l").total,1);
  assert.equal(busca("coca cola").total,1);
  assert.equal(busca("aroz").correccion,"arroz");
  assert.equal(busca("arr").total,4);
});
test("Las marcas se combinan y el rango solo considera los precios elegibles",()=>{
  assert.equal(buscar("marcas=Sol&marcas=Sur").total,2);
  assert.equal(buscar("marcas=Sol&hastaPrecio=1000").filas[0].precio,910);
  assert.equal(buscar("desdePrecio=1500").total,0);
  assert.equal(buscar("formato=g:37").total,0);
  assert.equal(buscar("cobertura=cadenas").total,1);
});
test("Cada marca aparece una vez aunque las tiendas la escriban distinto",()=>{
  const p=(id,marca,nombre,precio=2500)=>({...producto(id,precio,marca,nombre),categoria:"bebidas"});
  const origen=[
    [p("a","Coca-Cola","Bebida Coca-Cola Zero 3 L"),p("n","Nestlé","Leche Condensada Nestlé 397 g"),p("i","Iansa Agro","Arroz Iansa Agro 1 kg"),p("b","Barcel","Snack Barcel 100 g")],
    [p("s","Sprite Zero","Bebida Sprite Zero Chill Lata 350 cc"),p("r","Barceló","Ron Barceló 700 cc")],
    [p("c","coca cola zero","Bebida Coca Cola Zero 3 L"),p("m","nestle","Leche condensada Nestlé 397 g"),p("t","sprite","Bebida Sprite zero chill lata 350 ml"),p("k","iansa","Azúcar Iansa 1 kg")],
    [p("d","CocaCola","Bebida Sin Azúcar Botella 3 L Coca-Cola"),p("o","Nestle","Leche Condensada 397 g Nestle")]
  ];
  const antes=JSON.stringify(origen);
  const g=agrupar(origen);
  const consulta=q=>consultar(g,new URLSearchParams("categoria=bebidas&"+q));
  assert.deepEqual(consulta("").marcas,["Barcel","Barceló","Coca-Cola","Iansa","Iansa Agro","Nestlé","Sprite"]);
  assert.equal(JSON.stringify(origen),antes);
  const juntos=g.map(x=>x.ofertas.filter(Boolean).map(o=>o.id).join(""));
  for(const x of ["acd","nmo","st"])assert.ok(juntos.includes(x),x+" en "+juntos);
  // Los enlaces guardados con la escritura anterior siguen funcionando.
  for(const m of ["Coca-Cola","coca cola","CocaCola","coca cola zz"])assert.equal(consulta(new URLSearchParams({marcas:m})).total,1,m);
  assert.equal(consulta("marca=coca+co").total,1);
  assert.equal(consulta("marca=iansa").total,1);
});
test("Una distancia de cinco veces no se presenta como ahorro",()=>{
  const p=(id,precio,nombre="Néctar Watt's Tuttifrutilla 200 ml",marca="Watt's")=>producto(id,precio,marca,nombre);
  const g=agrupar([[p("a",2290)],[p("b",2250)],[p("c",290,"Néctar Watts tuttifrutilla 200 ml","watts")],[p("d",300)]]);
  assert.deepEqual(g.map(x=>x.ofertas.filter(Boolean).map(o=>o.id).join("")).sort(),["ab","cd"]);
  assert.equal(agrupar([[p("a",1000)],[p("b",4900)]]).length,1);
});
test("El catálogo solo compara una fuente web por supermercado",()=>{
  assert.ok(tiendas.every(([o])=>o.endsWith("-web")));
  assert.equal(new Set(tiendas.map(([,n])=>n)).size,tiendas.length);
  assert.equal(buscar("tiendas=hualpen,collao").total,0);
  assert.equal(buscar("local=1").total,buscar("").total);
});

test("Precio por kilo de despensa con contenido explícito",()=>{
  const [grupo]=agrupar([[{...producto("p",1450,"Sol","Arroz 500 g"),categoria:"despensa"}]]);
  assert.equal(grupo.ofertas[0].precioKilo,2900);
});

import {leerAlvi} from "../src/alvi.ts";
import {rutasAlvi,rutasCuenta,seccion as rutaWeb} from "../src/rutas-web.ts";

test("Alvi muestra solo precio regular por unidad y respeta los agotados",()=>{
  const ficha=(slug,html)=>'<div><div><div><p>Marca</p><a href="/product/'+slug+'" title="Producto 1 kg">Producto</a></div></div>'+html+'</div>';
  const socio='<div>Precio socio Desde 2 un $1.500 c/u</div>';
  const agregar='<button aria-label="Agregar">Agregar</button>';
  const regular='<div><div><p>Precio regular</p></div><div>$2.350 c/u</div></div>';
  const html=ficha("normal",socio+regular+agregar)+ficha("club",socio+agregar)+
    ficha("agotado",'<button disabled aria-label="Sin stock">Sin stock</button>')+
    ficha("peso",regular.replace("c/u","por kg")+agregar);
  const {total,items}=leerAlvi(html,1,"https://www.alvi.cl/category/abarrotes");
  assert.equal(total,4);
  assert.deepEqual(items.map(p=>p.offers),[{price:2350,availability:"InStock"},{price:null,availability:"OutOfStock"}]);
  assert.equal(items[0].brand.name,"Marca");
});
test("No se confunden categorías de origen ni se aceptan rutas arbitrarias",()=>{
  assert.equal(rutaWeb(rutasCuenta,["--categoria=yoghurt"])[0],"lacteos");
  assert.equal(rutaWeb(rutasAlvi,["--categoria=botilleria"])[0],"bebidas");
  assert.throws(()=>rutaWeb(rutasAlvi,["--categoria=constructor"]));
  assert.throws(()=>rutaWeb(rutasCuenta,["--categoria=../"]));
});

import {revisarAcceso,AccesoPendiente} from "../src/acceso.ts";
test("Se detiene la importación ante restricciones sin deducir el stock",()=>{
  for(const estado of [401,403,429])assert.throws(()=>revisarAcceso(estado,""),AccesoPendiente);
  assert.throws(()=>revisarAcceso(200,"Robot or human?"),AccesoPendiente);
  assert.doesNotThrow(()=>revisarAcceso(200,"Despensa"));
});

import {cacheRenovable} from "../src/cache.ts";
test("Renueva en segundo plano, comparte la carga y limita la antigüedad",async()=>{
  let reloj=0, llamadas=0, resolver, rechazar;
  const obtener=cacheRenovable(()=>new Promise((ok,fallo)=>{llamadas++;resolver=ok;rechazar=fallo}),240000,60000,()=>reloj);
  const inicial=obtener();
  assert.equal(inicial,obtener());
  resolver("primera");
  assert.equal(await inicial,"primera");
  reloj=240001;
  assert.equal(await obtener(),"primera");
  assert.equal(await obtener(),"primera");
  assert.equal(llamadas,2);
  resolver("segunda");
  await Promise.resolve();
  assert.equal(await obtener(),"segunda");
  reloj+=300001;
  const vencida=obtener();
  rechazar(new Error("sin conexión"));
  await assert.rejects(vencida);
  const siguiente=obtener();
  resolver("tercera");
  assert.equal(await siguiente,"tercera");
});

import {obtenerReferencia} from "../src/referencia.ts";
test("Informe web: distingue las dos variedades Tucapel y rechaza envases, marcas y fichas ambiguas",async()=>{
  const arroz={nombre:"Arroz Grado 2 Grano Largo Bolsa 1 kg Tucapel",cadena:"acuenta",marca:"Tucapel"};
  const url="https://www.acuenta.cl/p/arroz-grado-2-grano-largo-bolsa-1-kg-tucapel-";
  const harina={cadena:"alvi",marca:"Mont Blanc",nombre:"Harina Mont Blanc sin polvos 1 Kg"};
  const fichas=[{...arroz,url:url+"2413"},{...arroz,url:url+"2411"},
    {...harina,url:"a"},{...harina,url:"b"},
    {cadena:"alvi",nombre:"Aceite vegetal botella",marca:"natura",url:"otro"},
    {cadena:"alvi",nombre:"Azúcar blanca Iansa 1 Kg",marca:"Otra",url:"c"},
    {cadena:"alvi",nombre:"Levadura seca Collico 250 g",marca:"Collico",url:"d"}];
  const db={collection:()=>({find:()=>({toArray:()=>fichas}),aggregate:([{$match}])=>{
    assert.equal($match.alcance,"web");assert.equal($match.sucursalId,null);
    return {toArray:()=>[]};
  }})};
  const {tiendas,basicos}=await obtenerReferencia(db);
  assert.equal(basicos.length,15);
  assert.equal(tiendas.length,5);
  assert.equal(tiendas.find(t=>t.nombre==="aCuenta").productos[0].url,url+"2411");
  assert.equal(tiendas.find(t=>t.nombre==="Alvi").productos.filter(Boolean).length,0);
});

test("La canasta universal cambia solo tres básicos y conserva la original",async()=>{
  const db={collection:()=>({find:()=>({toArray:()=>[]}),aggregate:()=>({toArray:()=>[]})})};
  const original=await obtenerReferencia(db);
  const universal=await obtenerReferencia(db,"universal");
  assert.equal(original.canasta,"original");
  assert.equal(universal.basicos.length,15);
  assert.equal(new Set(universal.basicos).size,15);
  assert.deepEqual(universal.basicos.filter((b,i)=>b!==original.basicos[i]),[
    "Aceite de maravilla Chef · 1 L","Porotos negros Banquete · 1 kg","Crema de espárragos Maggi · 68 g"
  ]);
  assert.deepEqual(original.basicos,(await obtenerReferencia(db,"original")).basicos);
  assert.ok(universal.tiendas.every(t=>t.productos.length===15&&t.precios.length===0));
});

const ciclos=runInNewContext(readFileSync(new URL("../public/mis-listas.js",import.meta.url),"utf8")+"\n({siguienteCiclo,firmaLista})");
test("Las listas mensuales respetan el día original después de febrero",()=>{
  const siguiente=ciclos.siguienteCiclo;
  assert.equal(siguiente("2027-01-31","mensual","2027-01-31"),"2027-02-28");
  assert.equal(siguiente("2027-01-31","mensual","2027-02-28"),"2027-03-31");
  assert.equal(siguiente("2028-01-31","mensual","2028-01-31"),"2028-02-29");
  assert.equal(siguiente("2026-12-15","mensual","2026-12-30"),"2027-01-15");
});
test("Listas atrasadas pasan a la siguiente fecha sin duplicar ciclos",()=>{
  assert.equal(ciclos.siguienteCiclo("2026-12-01","semanal","2026-12-15"),"2026-12-22");
  assert.equal(ciclos.siguienteCiclo("2026-12-01","quincenal","2026-12-29"),"2026-12-31");
});
test("Comparar ciclos requiere los mismos productos, cantidades y límite de tiendas",()=>{
  const a={id:"a",cantidad:1},b={id:"b",cantidad:2};
  const firma=ciclos.firmaLista([a,b],"2");
  assert.equal(firma,ciclos.firmaLista([b,a],"2"));
  assert.notEqual(firma,ciclos.firmaLista([a,b],"todas"));
  assert.notEqual(firma,ciclos.firmaLista([a,{...b,cantidad:1}],"2"));
  assert.notEqual(firma,ciclos.firmaLista([a],"2"));
});

import {alternativas,identidad} from "../src/alternativas.ts";
test("Alternativas respetan formato, variedad y marca, sin mezclar paquetes ni días",()=>{
  const dia="2026-12-15";
  const aceite=(id,marca,precio,nombre="Aceite de Maravilla "+marca+" 900 ml")=>({id,marca,nombre,precio,categoria:"despensa",observadoEn:dia,disponibilidad:"publicado"});
  const base=aceite("a","Natura",3100);
  const ofertas=[base,aceite("b","Coliseo",2390,"Aceite de Maravilla Coliseo 900 cc"),
    aceite("c","Sol",600,"Aceite de Maravilla Sol 1 L"),
    aceite("d","Luna",500,"Aceite Vegetal Luna 900 ml"),
    aceite("e","NÁTURA",300),{...aceite("f","Uno",200),observadoEn:"2026-12-14"},
    {...aceite("g","Dos",100),disponibilidad:"agotado"},{...aceite("h","Tres",90),muestra:true}];
  const grupos=ofertas.map((p,i)=>({ofertas:i===0?[p,null]:[null,p]}));
  assert.equal(alternativas(grupos,["a"],dia)[0].opciones[0][1].id,"b");
  assert.equal(alternativas(grupos,["a"],"2026-12-16")[0].opciones.length,0);
  assert.equal(identidad({...base,nombre:"Pack Aceite de Maravilla Natura 2 x 450 ml"}),undefined);
  assert.equal(identidad({...base,marca:null}),undefined);
  assert.equal(identidad({...base,nombre:"Aceite Natura 1 L"}),undefined);
  assert.equal(identidad({...base,nombre:"Leche entera Natura 1 L"}).clave,identidad({...base,nombre:"Leche entera Natura 1000 ml"}).clave);
  assert.notEqual(identidad({...base,nombre:"Leche entera Natura 1 L"}).clave,identidad({...base,nombre:"Leche entera sin lactosa Natura 1 L"}).clave);
  assert.equal(alternativas([...grupos,{ofertas:[{...base,id:"duplicada"},null]}],["a"],dia)[0].opciones.length,0);
});
test("El ahorro de la lista usa cantidades y respeta el máximo de tiendas",()=>{
  const {proponerMarcas,simularMarcas}=runInNewContext(readFileSync(new URL("../public/alternativas.js",import.meta.url),"utf8")+"\n({proponerMarcas,simularMarcas})",{planificarCompra:planificar,disponible:p=>p?.precio>0});
  const dia="2026-12-15",f=(id,precio)=>({id,precio,observadoEn:dia});
  const ls=["a","b","c"].map((id,i)=>({id,cantidad:2,costos:[200,null,null],ofertas:[f(id,100),null,null]}));
  const opciones=new Map([["a",[[null,f("x",30),null]]],["b",[[null,null,f("y",40)]]]]);
  const base=planificar(ls,canalesPlan,2).mejor;
  const cambios=proponerMarcas(ls,canalesPlan,2,base,opciones,dia);
  assert.equal(cambios.length,1);
  assert.equal(simularMarcas(ls,canalesPlan,2,cambios).plan.total,460);
  assert.equal(simularMarcas(ls,canalesPlan,2,[]).plan.total,600);
  const todos=proponerMarcas(ls,canalesPlan,3,base,opciones,dia);
  assert.equal(simularMarcas(ls,canalesPlan,3,todos).plan.total,340);
});

import {ranking} from "../src/ranking.ts";
const fechaRanking="2026-12-15";
function filaRanking(n,precios){
  return {formato:"g:1000",ofertas:precios.map((precio,i)=>precio?{
    nombre:"Harina de trigo "+n+" 1 kg",marca:"Sol",categoria:"despensa",precio,
    id:n+"-"+i,observadoEn:fechaRanking,disponibilidad:"publicado"
  }:null)};
}
test("Ranking: compara la misma canasta, conserva empates y excluye productos sin coincidencia",()=>{
  const filas=Array.from({length:5},(_,i)=>filaRanking(i,[1000,900,900]));
  filas.push(filaRanking(6,[10,null,50]));
  const d=ranking(filas,fechaRanking,"despensa");
  assert.deepEqual(d.ids,[0,1,2]);
  assert.deepEqual(d.posiciones.map(p=>p.total),[4500,4500,5000]);
  assert.equal(d.productos.length,5);
  assert.equal(ranking(filas,fechaRanking,"despensa",[2,0]).productos.length,6);
  assert.equal(ranking(filas,"2026-12-16","despensa").posiciones.length,0);
});
test("Ranking: las muestras, fichas duplicadas, agotados, marcas y formatos distintos no generan puestos",()=>{
  const filas=Array.from({length:9},(_,i)=>filaRanking(i,[1000,2000]));
  filas[0].ofertas[0].muestra=true;
  filas[1].ofertas[0].disponibilidad="agotado";
  filas[2].ofertas[0].marca="Otra";
  filas[3].ofertas[0].nombre="Harina de trigo 3 500 g";
  filas.push(filaRanking(4,[900,null]));
  const d=ranking(filas,fechaRanking,"despensa",[0,1]);
  assert.equal(d.productos.length,4);
  assert.deepEqual(d.posiciones,[]);
});

import {claveProducto,sinMedidaRepetida} from "../src/emparejar.ts";
test("Comparación entre cinco cadenas: alias, envase y medida equivalentes conservan los identificadores",()=>{
  const nombres=["Aceite de oliva Chef extra virgen 500 ml","Aceite de oliva Chef extra virgen 500 ml",
    "Aceite Chef oliva extra virgen 500 cc","Aceite Oliva Extra Virgen Botella 0,5 L Chef",null,null,"Aceite de oliva Chef extra virgen 500 ml"];
  const datos=agrupar(nombres.map((nombre,i)=>nombre?[{...producto(String(i),1000+i,"Chef",nombre),observadoEn:fechaRanking}]:[]));
  assert.equal(datos.length,1);
  assert.deepEqual(datos[0].ofertas.filter(Boolean).map(p=>p.id),["0","1","2","3","6"]);
  assert.deepEqual(ranking(datos,fechaRanking,"despensa",[0,1,2,3,4]).productos[0].precios,[1000,1001,1002,1003,1006]);
});
test("No confundir variedades, formatos, packs, envases incompatibles ni restricciones",()=>{
  for(const [a,b] of [
    ["Arroz G2 500 g","Harina de arroz 500 g"],["Arroz G2 500 g","Arroz G1 500 g"],
    ["Vinagre vino blanco 500 ml","Vinagre vino blanco 1 L"],["Leche 1 L","Leche 2 x 500 ml"],
    ["Agua mineral botella 500 ml","Agua mineral lata 500 ml"],["Leche sin lactosa 1 L","Leche 1 L"],
    ["Agua mineral sin gas con azucar 1 L","Agua mineral con gas sin azucar 1 L"]
  ])assert.equal(agrupar([[producto("a",500,"Sur",a)],[producto("b",500,"Sur",b)]]).length,2);
  assert.equal(claveProducto(producto("x",100,"Sin marca","Leche 1 L"),"ml:1000"),undefined);
});
test("Un duplicado en una tienda impide fusionar candidatos",()=>{
  const p=(id,n)=>producto(id,500,"Sur",n);
  const datos=agrupar([[p("a","Vinagre de manzana 500 ml"),p("b","Vinagre manzana botella 500 cc")],[p("c","Vinagre Manzana 0,5 L")]]);
  assert.equal(datos.length,3);
});
test("Medida repetida solo en una unidad inequívoca",()=>{
  assert.equal(sinMedidaRepetida("Leche entera 1 l 1 L Sur"),"Leche entera 1 l Sur");
  for(const n of ["Pack 1 L 1 L","Atún neto 100 g 100 g","Leche 2x500 ml 500 ml","Pan 500 g 400 g"])assert.equal(sinMedidaRepetida(n),n);
});
test("Rutas oficiales expandidas sin repetir el pasillo de Unimarc",()=>{
  assert.equal(ruta("jumbo","yoghurt"),"lacteos-huevos-y-congelados/yoghurt");
  assert.throws(()=>ruta("unimarc","yoghurt"));
  for(const tienda of ["jumbo","santa-isabel","unimarc"])for(const c of ["mascotas","panaderia","frutas"])assert.ok(ruta(tienda,c));
  for(const c of ["lacteos","yoghurt","quesos","cecinas"])assert.equal(rutaWeb(rutasAlvi,["--categoria="+c])[0],c==="yoghurt"?"lacteos":c);
});

test("Básicos verificados conservan la categoría aunque se vendan en pasillos distintos",()=>{
  const datos=agrupar(tiendas.map(([o])=>o==="alvi-web"||o==="jumbo-web"?[{
    ...producto(o,800,"Collico",o==="alvi-web"?"Levadura seca Collico 125 g":"Levadura Seca Collico 125 g"),
    categoria:o==="alvi-web"?"panaderia":"despensa",observadoEn:fechaRanking
  }]:[]));
  assert.equal(datos.length,1);
  assert.equal(datos[0].ofertas[6].categoria,"despensa");
  assert.equal(ranking(datos,fechaRanking,"despensa",[0,4]).productos.length,1);
});

import {Paginacion} from "../src/paginacion.ts";
test("Paginación: ajustar el último bloque al crecer o disminuir el contador",()=>{
  const p=new Paginacion(40);
  assert.deepEqual(p.actualizar(880,1),{paginas:22,esperadas:40});
  assert.equal(p.actualizar(881,22).paginas,23);
  assert.equal(p.actualizar(882,23).esperadas,2);
  assert.equal(p.actualizar(880,23).esperadas,0);
  p.comprobar(880);
});
test("Paginación: la deriva no se acumula y la cobertura usa el máximo",()=>{
  const p=new Paginacion(50);
  p.actualizar(200,1);
  p.actualizar(204,2);
  assert.throws(()=>p.actualizar(208,3));
  p.actualizar(196,4);
  assert.throws(()=>p.comprobar(193));
  p.comprobar(194);
  for(const n of [0,-1,NaN,0.5,5001])assert.throws(()=>new Paginacion(50,5000).actualizar(n,1));
});

test("Actions recupera solo la categoría pendiente y respeta el bloqueo de acceso",t=>{
  const flujo=readFileSync(new URL("../.github/workflows/precios.yml",import.meta.url),"utf8").replaceAll("\r","");
  const bucle=flujo.slice(flujo.indexOf("          fallos=0"));
  assert.ok(bucle.includes("pendientes=()"));
  for(const [codigo,salida,veces] of [[1,0,3],[42,42,1],[2,1,3]]){
    const script=`set -e
      tienda=jumbo
      categorias=(mascotas frutas)
      GITHUB_STEP_SUMMARY=/dev/null
      sleep(){ :; }
      n=0
      importar(){
        echo "intento $1"
        if [[ "$1" == frutas ]]; then return 0; fi
        n=$((n+1))
        if [[ "$n" == 3 && ${codigo} == 1 ]]; then return 0; fi
        return ${codigo}
      }
    `+bucle;
    const r=spawnSync("bash",["-s"],{input:script,encoding:"utf8"});
    if(r.error?.code==="ENOENT" && process.platform==="win32")return t.skip("Bash no instalado");
    assert.equal(r.status,salida,r.stderr);
    assert.equal(r.stdout.match(/intento mascotas/g)?.length,veces);
    assert.equal(r.stdout.match(/intento frutas/g)?.length??0,codigo===42?0:1);
  }
});

import {primerasPaginas} from "../src/catalogo.ts";
test("Primeras páginas: reutilizar solo la consulta pública de la versión actual",()=>{
  const tiendas="jumbo-web,santa-isabel-web";
  const buscar=primerasPaginas(grupos,tiendas);
  const base=new URLSearchParams({pagina:"1",categoria:"",buscar:"",orden:"comparables",cobertura:"todos",tiendas});
  assert.equal(buscar(base),buscar(base));
  for(const extra of [{buscar:"leche"},{ids:""},{marcas:"Sur"},{pagina:"2"},{tiendas:"jumbo-web"},{categoria:"cervezas",orden:"litro"},{orden:"menor"},{disponible:"1"}]){
    const q=new URLSearchParams({...Object.fromEntries(base),...extra});
    assert.deepEqual(buscar(q),consultar(grupos,q));
    assert.notEqual(buscar(q),buscar(base));
  }
});

import {origen as origenMonitor,resumen as resumenMonitor} from "../src/monitor.ts";
test("Monitor separa totales diarios, última ejecución y recuperación",()=>{
  const datos=[100,200].map((hora,i)=>({hora,total:i?70:10,cadena:"jumbo",categoria:"mascotas",dia:"2026-12-15",precio:i?60:9,agotados:i?10:1}));
  const [t]=resumenMonitor(datos,"2026-12-15",[{cadena:"jumbo",inicio:150,estado:"failure",fallos:["mascotas"]}]);
  assert.equal(t.total,80);
  assert.equal(t.recientes,70);
  assert.equal(t.alerta,true);
  assert.equal(t.categorias[0].fallo,true);
  assert.equal(t.categorias[0].pendiente,false);
  assert.equal(resumenMonitor(datos,"2026-12-16",[])[0].alerta,false);
});
test("Monitor detecta la caída del 15 % sin alertar por separar yogur",()=>{
  const lote=(dia,categoria,total)=>({cadena:"acuenta",dia,categoria,total,hora:10,precio:total,agotados:0});
  const a=[lote("2026-12-14","lacteos",100),lote("2026-12-15","lacteos",55),lote("2026-12-15","yoghurt",45)];
  assert.equal(resumenMonitor(a,"2026-12-15",[])[3].alerta,false);
  a.push(lote("2026-12-14","carnes",100),lote("2026-12-15","carnes",85));
  assert.equal(resumenMonitor(a,"2026-12-15",[])[3].alerta,true);
  assert.equal(origenMonitor("https://www.acuenta.cl/ca/la-boti/80?page=2","bebidas").categoria,"botilleria");
  assert.equal(origenMonitor("https://www.jumbo.cl.example.org/despensa","despensa"),undefined);
});

import {sesionPrivada} from "../src/monitor-sesion.ts";
test("Monitor privado rechaza accesos sin credencial, de otros orígenes y de sesiones pasadas",()=>{
  const acceso=sesionPrivada(3598);
  const {username,password}=acceso.httpCredentials;
  const valido="Basic "+Buffer.from(username+":"+password).toString("base64");
  function probar(s,auth,host="127.0.0.1:3598",sitio="same-origin"){
    let codigo=0;
    const req={headers:{host},get:k=>k==="Sec-Fetch-Site"?sitio:auth};
    const res={set:()=>res,sendStatus:n=>{codigo=n}};
    s.proteger(req,res,()=>{codigo=200});
    return codigo;
  }
  assert.equal(probar(acceso,undefined),401);
  assert.equal(probar(acceso,"Basic incorrecto"),401);
  assert.equal(probar(acceso,valido,"ejemplo.test"),403);
  assert.equal(probar(acceso,valido,undefined,"cross-site"),403);
  assert.equal(probar(acceso,valido),200);
  assert.equal(probar(sesionPrivada(3598),valido),401);
});

import expressMonitor from "express";
import {once as alEvento} from "node:events";
import {URI} from "otpauth";
import {crearAcceso,sitioMonitor} from "../src/monitor-claves.ts";
import {monitorMovil} from "../src/monitor-movil.ts";

test("Monitor privado: dos factores y sesiones independientes, rechazo de reutilización, expiración y revocación",async()=>{
  let ahora=1800000000000;
  const password="prueba de dos factores";
  const {config,uri}=await crearAcceso(password);
  let vigente=config;
  const totp=URI.parse(uri);
  assert.equal(JSON.stringify(config).includes(totp.secret.base32),false);
  assert.equal(JSON.stringify(config).includes(password),false);
  const app=expressMonitor();
  app.set("trust proxy",1);
  const panel=expressMonitor.Router();
  panel.get("/datos",(_,res)=>res.json({ok:true}));
  app.use("/monitor",monitorMovil(async()=>vigente,panel,()=>ahora));
  const server=app.listen(0,"127.0.0.1");
  await alEvento(server,"listening");
  try{
    const base="http://127.0.0.1:"+server.address().port+"/monitor/";
    const pedir=(path,cookie="",body,origin=sitioMonitor)=>fetch(base+path,{
      method:body?"POST":"GET",redirect:"manual",body:JSON.stringify(body),
      headers:{"Content-Type":"application/json",cookie,origin,"X-Forwarded-Host":"canasta-biobio.onrender.com","X-Forwarded-Proto":"https"}
    });
    const codigo=()=>totp.generate({timestamp:ahora});
    const credenciales=r=>r.headers.getSetCookie().map(c=>c.split(";")[0]);
    assert.equal((await pedir("datos")).status,401);
    assert.equal((await pedir("panel.js")).status,401);
    const entrar=(passwordIngresada=password,token=codigo())=>pedir("entrar","",{codigo:token,password:passwordIngresada});
    assert.equal((await pedir("entrar","",{codigo:codigo()})).status,401);
    assert.equal((await pedir("entrar","",{password})).status,401);
    assert.equal((await pedir("entrar","",{codigo:codigo(),password},"https://example.org")).status,403);
    assert.equal((await entrar(password+"x")).status,401);
    assert.equal((await entrar(password,totp.generate({timestamp:ahora-900000}))).status,401);
    const alta=await entrar();
    assert.equal(alta.status,204);
    for(const c of alta.headers.getSetCookie()){
      for(const bandera of ["Secure","HttpOnly","SameSite=Strict"])assert.ok(c.includes(bandera));
    }
    const sesion=r=>credenciales(r).find(v=>v.startsWith("__Host-cb-sesion="));
    const pc=sesion(alta);
    assert.equal((await pedir("datos",pc)).status,200);
    assert.equal((await entrar()).status,401);
    ahora+=30000;
    const celular=sesion(await entrar());
    assert.notEqual(pc,celular);
    assert.equal((await pedir("datos",pc)).status,200);
    assert.equal((await pedir("datos",celular)).status,200);
    assert.equal((await pedir("salir",pc,{})).status,204);
    assert.equal((await pedir("datos",pc)).status,401);
    assert.equal((await pedir("datos",celular)).status,200);
    ahora+=901000;
    assert.equal((await pedir("datos",celular)).status,401);
    const otra=sesion(await entrar());
    vigente=null;
    assert.equal((await pedir("datos",otra)).status,401);
    vigente=config;
    assert.equal((await pedir("datos",otra)).status,401);
    for(let i=0;i<5;i++)assert.equal((await entrar(password+"x")).status,401);
    assert.equal((await entrar()).status,429);
    ahora+=301000;
    assert.equal((await entrar()).status,204);
  }finally{server.close()}
});
import {edadPrecio,caida,horario} from "../src/calidad.ts";
test("Antigüedad por día de Chile, incluso con cambios de mes",()=>{
  assert.equal(edadPrecio("2026-12-01","2026-12-01"),0);
  assert.equal(edadPrecio("2026-12-01","2026-11-30"),1);
  assert.equal(edadPrecio("2026-12-01","2026-11-25"),6);
  assert.equal(edadPrecio("2026-12-01","2026-12-02"),-1);
  assert.equal(edadPrecio("2026-12-01",""),-1);
});
test("Un precio anterior permanece en detalle sin competir por ahorro, mínimo ni oferta",()=>{
  const viejo=lectura("a",500,1500,{antiguedad:1,detector:{estado:"minimo"}});
  const hoy=lectura("b",900,900,{antiguedad:0});
  const g=agrupar([[viejo],[hoy]]);
  const [fila]=consultar(g,new URLSearchParams()).filas;
  assert.equal(fila.precio,900);
  assert.equal(fila.diferencia,null);
  assert.equal(fila.completas[0].precio,500);
  assert.equal(consultar(g,new URLSearchParams("detector=ofertas")).filas.length,0);
  assert.equal(consultar(g,new URLSearchParams("cobertura=cadenas")).filas.length,0);
  assert.equal(destacados(g).ahorros.length,0);
  assert.equal(destacados(g).bajadas.length,0);
  const antiguas=agrupar([[viejo],[{...hoy,antiguedad:1}]]);
  assert.equal(consultar(antiguas,new URLSearchParams("disponible=1")).filas.length,1);
  assert.equal(destacados(antiguas).ahorros[0].diferencia,400);
  assert.equal(destacados(antiguas).bajadas[0].p.antiguedad,1);
  assert.equal(consultar(antiguas,new URLSearchParams()).filas[0].precio,500);
  assert.equal(destacados(agrupar([[{...viejo,antiguedad:2}]])).bajadas.length,0);
});
test("Repetir cuando cae al menos 15 % sin exigir datos previos a una categoría nueva",()=>{
  assert.equal(caida(37,44),true);
  assert.equal(caida(42,44),false);
  assert.equal(caida(85,100),true);
  assert.equal(caida(86,100),false);
  assert.equal(caida(20,0),false);
});
test("Horario del monitor sigue el calendario chileno en invierno y verano",()=>{
  assert.equal(horario(Date.parse("2026-12-16T05:39:32Z")).hora,"02:39");
  assert.equal(horario(Date.parse("2026-12-16T05:39:32Z")).alerta,true);
  assert.equal(horario(Date.parse("2026-12-16T12:00:00Z")).alerta,false);
  assert.equal(horario(Date.parse("2026-07-16T13:30:00Z")).alerta,false);
  assert.equal(horario(Date.parse("2026-07-16T13:31:00Z")).alerta,true);
});
import {turnosDelDia} from "../src/calidad.ts";
import {indiceDiario,opcionesDiarias} from "../src/dia.ts";
test("Actions programa mañana y tarde en Santiago y serializa las cargas",()=>{
  const yaml=readFileSync(new URL("../.github/workflows/precios.yml",import.meta.url),"utf8").replaceAll("\r","");
  assert.deepEqual([...yaml.matchAll(/- cron: '([^']+)'\n      timezone: America\/Santiago/g)].map(m=>m[1]),["7 9 * * *","7 17 * * *","46 9 * * *","46 17 * * *","16 11 * * *","16 19 * * *"]);
  assert.match(yaml,/group: precios-biobio\n  cancel-in-progress: false/);
  assert.match(yaml,/github.event.schedule == '7 17 \* \* \*'/);
});
test("Dos turnos independientes, sin contar ejecuciones manuales ni otras fechas",()=>{
  const dia="2026-12-17";
  const run=(id,hora,turno)=>({id,event:"schedule",created_at:dia+"T"+hora+":00Z",display_title:"Precios web "+turno,conclusion:"success"});
  const m=run(1,"12:10","09:00"),t=run(2,"20:08","17:00");
  const manual={...t,id:3,event:"workflow_dispatch"};
  const diaPrevio={...t,id:4,created_at:"2026-12-17T01:00:00Z"};
  const turnos=turnosDelDia(dia,[manual,diaPrevio,t,m]);
  assert.deepEqual(turnos.map(x=>[x.run,x.hora,x.alerta]),[[1,"09:10",false],[2,"17:08",false]]);
  assert.equal(turnosDelDia(dia,[manual,m],new Date(dia+"T19:00Z"))[1].estado,"Pendiente");
  assert.equal(turnosDelDia(dia,[manual,m],new Date(dia+"T20:31Z"))[1].alerta,true);
  assert.equal(turnosDelDia(dia,[{...t,conclusion:"failure"},m])[1].alerta,true);
  assert.equal(horario(Date.parse("2026-07-17T21:00Z"),17).diferencia,0);
  assert.equal(horario(Date.parse("2026-12-17T20:31Z"),17).alerta,true);
});
test("Las dos lecturas usan la misma clave de Atlas hasta medianoche de Chile",()=>{
  assert.equal(opcionesDiarias.unique,true);
  const clave=fecha=>Object.keys(indiceDiario).map(k=>({productoId:"A",alcance:"web",sucursalId:null,dia:diaChile(new Date(fecha))})[k]);
  assert.deepEqual(clave("2026-12-17T12:00Z"),clave("2026-12-17T20:00Z"));
  assert.notDeepEqual(clave("2026-12-17T20:00Z"),clave("2026-12-18T03:00Z"));
});

import {niveles,medidaMayorista,ofertaVolumen,paginaMayorista} from "../src/mayorista.ts";

test("Alvi exige tramos inequívocos y distingue precio regular de precio de socio",()=>{
  const tramos=niveles("Precio socio Desde 2 un $6.270 c/u Ahorra 38% Desde 1 un $6.580 c/u Ahorra 35% Precio regular",10050);
  assert.deepEqual(tramos,[{desde:1,precio:6580},{desde:2,precio:6270}]);
  for(const s of ["Desde2un$12.000c/u","Desde0un$100c/u","Desde1un$100c/uDesde1un$90c/u","Desde2un$200c/uDesde1un$100c/u","2x$3.000"])
    assert.deepEqual(niveles("Precio socio"+s+"Precio regular",10050),[]);
  const p={id:"a".repeat(24),nombre:"Mayonesa",precio:10050,observadoEn:"2026-12-16",mayorista:{tramos,medida:medidaMayorista("1,94 kg","Mayonesa")}};
  const e=ofertaVolumen(p);
  assert.equal(e.ahorro,620);assert.equal(Math.round(e.referencia),3232);
  assert.equal(ofertaVolumen({...p,mayorista:{tramos:tramos.slice(0,1)}}),null);
  const filtrar=q=>paginaMayorista([e],new URLSearchParams(q),p.observadoEn).items.length;
  assert.equal(filtrar("unidad=kg&buscar=mayonésa"),1);
  assert.equal(filtrar("unidad=L"),0);assert.equal(filtrar("maximo=1"),0);
  assert.equal(filtrar("ids="+p.id),1);assert.equal(filtrar("ids="),0);
  assert.equal(paginaMayorista([e],new URLSearchParams(),"2026-12-17").total,0);
});
test("Alvi normaliza la medida declarada y descarta paquetes ambiguos",()=>{
  assert.deepEqual(medidaMayorista("900 ml","Aceite"),{unidad:"L",cantidad:0.9});
  assert.deepEqual(medidaMayorista("500 g","Arroz"),{unidad:"kg",cantidad:0.5});
  assert.deepEqual(medidaMayorista("12 un","Huevos"),{unidad:"un",cantidad:12});
  assert.equal(medidaMayorista("500 g","Pack 2 x 500 g"),null);
  assert.equal(medidaMayorista("1 kg","Pollo aprox"),null);
  assert.equal(medidaMayorista("170 kg","Papel 170mts"),null);
  assert.equal(medidaMayorista("1800 un","Pasta dental 6 un de 50 g"),null);
  assert.deepEqual(medidaMayorista("1 L","Aceite 1000 ml"),{unidad:"L",cantidad:1});
});

test("Las equivalencias revisadas en Atlas conservan enlaces e identificadores",()=>{
  const aceite=(id,precio=2450)=>lectura(id,precio,precio,{grupoCatalogo:{clave:"aceite",marca:"Cuisine & Co",nombre:"Aceite de Maravilla 900 ml"},marca:"Cuisine & Co",nombre:"Aceite de Maravilla 900 ml",imagen:"https://ejemplo.cl/arquivos/ids/"+id+"/Aceite-maravilla-900-ml.jpg"});
  const g=agrupar([[aceite("a"),aceite("b")],[aceite("c",2430),aceite("d",2430)]]);
  assert.equal(g.length,1);
  assert.equal(consultar(g,new URLSearchParams("ids=b")).filas[0].precio,2430);
  assert.equal(consultar(g,new URLSearchParams("buscar=aceite+900")).total,1);
  assert.equal(consultar(g,new URLSearchParams("buscar=aceite+90")).total,0);
  assert.equal(agrupar([[aceite("a"),aceite("b",3000)]]).length,2);
  assert.equal(agrupar([[aceite("a"),aceite("b"),{...aceite("c"),grupoCatalogo:undefined}]]).length,2);
  for(const cambio of [{observadoEn:"2026-12-11"},{disponibilidad:"agotado"},{grupoCatalogo:{...aceite("a").grupoCatalogo,nombre:"Otro"}}]){
    assert.equal(agrupar([[aceite("a"),{...aceite("b"),...cambio}]]).length,2);
  }
  assert.equal(agrupar([[aceite("a"),{...aceite("b"),grupoCatalogo:undefined}]]).length,2);
});
test("No presentar precios de hace dos días como recientes ni juntar días distintos",()=>{
  const a=lectura("a",500,600,{antiguedad:2,observadoEn:"2026-12-10"});
  const b=lectura("b",700,800,{antiguedad:1});
  const g=agrupar([[a],[b]]);
  assert.equal(destacados(g).ahorros.length,0);
  assert.equal(consultar(g,new URLSearchParams("disponible=1")).filas[0].precio,700);
  assert.equal(consultar(agrupar([[a]]),new URLSearchParams("disponible=1")).total,0);
});

import {candidatos,evaluar,aplicarRevision} from "../src/duplicados.ts";
test("Detector privado conserva cada ID y revoca coincidencias si cambia la presentación",()=>{
  const a=lectura("a",800,1000,{nombre:"Azúcar 1 kg",imagen:"https://example.org/a.jpg"});
  const b={...a,id:"b",nombre:"Azucar 1 kg",url:"https://example.org/b"};
  const [grupo]=candidatos([a,b]);
  const libro={[grupo.id]:{estado:"aprobado",fecha:"2026-12-17"}};
  const [fila]=agrupar([aplicarRevision([b,a],libro)]);
  assert.equal(fila.ofertas[0].variantes[0].id,"b");
  assert.equal(agrupar([aplicarRevision([a,b],{[grupo.id]:{estado:"rechazado"}})]).length,2);
  assert.equal(agrupar([aplicarRevision([a,{...b,imagen:"otra"}],libro)]).length,2);
  assert.equal(agrupar([aplicarRevision([a,{...b,precio:801}],libro)]).length,2);
  for(const cambio of [{marca:"Otro"},{nombre:"Azúcar 2 kg"},{grupoCatalogo:{clave:"existente"}}])
    assert.equal(candidatos([a,{...b,...cambio}]).length,0);
});
test("No aprobar fechas, categorías, precios, formatos ni disponibilidades incompatibles",()=>{
  const hoy="2026-12-17",fichas=[producto("a",900),producto("b",900)];
  const base={dia:hoy,precio:900,estado:"disponible",categoria:"despensa"};
  const leer=(cambio={},p=fichas)=>evaluar(p,new Map([["a",[base]],["b",[{...base,...cambio}]]]),hoy);
  assert.equal(leer().bloqueo,"");
  assert.equal(leer().iguales,1);
  for(const cambio of [{dia:"2026-12-16"},{categoria:"mascotas"},{precio:800},{estado:"agotado"}])assert.ok(leer(cambio).bloqueo);
  assert.ok(leer({},fichas.map(p=>({...p,nombre:"Azúcar"}))).bloqueo);
  assert.ok(evaluar(fichas,new Map(),hoy).bloqueo);
});

test("Render escribe únicamente en la base separada de revisiones",()=>{
  const roles=[{db:"canasta_revisiones",role:"readWrite"},{db:"canasta_biobio",role:"read"}];
  const info={authenticatedUsers:[{user:"canasta_render_lectura"}],authenticatedUserRoles:roles};
  assert.ok(perfilValido(info,"render"));
  roles[0].db="canasta_biobio";
  assert.ok(!perfilValido(info,"render"));
  roles[0].db="canasta_revisiones";
  roles[0].role="dbOwner";
  assert.ok(!perfilValido(info,"render"));
});

test("Las decisiones de Atlas usan versión y descartan registros inválidos",async()=>{
  const {almacen}=await import("../src/duplicados.ts");
  const col={
    async findOneAndUpdate(filtro,cambio,op){
      assert.deepEqual(filtro,{_id:"propietario",revision:4});
      assert.equal(cambio.$inc.revision,1);
      assert.equal(op.writeConcern.w,"majority");
      return null;
    },
    async findOne(){return {revision:4,libro:{invalido:{estado:"aprobado"}}}}
  };
  const a=almacen({db(nombre){
    assert.equal(nombre,"canasta_revisiones");
    return {collection:n=>{assert.equal(n,"duplicados");return col}};
  }});
  assert.equal(await a.guardar(4,{}),null);
  await assert.rejects(a.leer(),/inválidas/);
});

import {ventana,pendientes,plan,estadoCargas} from "../src/turnos.ts";
import {mover,resumen as informeTurno} from "../src/monitor.ts";

test("El respaldo espera más de 45 minutos y nunca invade otro turno",()=>{
  const a=h=>new Date("2026-12-17T"+h+"Z");
  assert.equal(ventana("46 9 * * *",a("12:45")),null);
  assert.deepEqual(ventana("46 9 * * *",a("12:46")),{dia:"2026-12-17",turno:9,respaldo:true});
  assert.deepEqual(ventana("7 9 * * *",a("12:07")),{dia:"2026-12-17",turno:9,respaldo:false});
  assert.equal(ventana("7 17 * * *",a("20:07")).turno,17);
  assert.equal(ventana("0 9 * * *",a("20:00")),null);
  assert.equal(ventana("16 11 * * *",a("20:00")),null);
  assert.equal(ventana("46 17 * * *",a("20:46")).turno,17);
  assert.equal(ventana("16 19 * * *",new Date("2026-12-18T03:01Z")),null);
  assert.equal(ventana("46 17 * * *",new Date("2026-07-17T21:45Z")),null);
  assert.throws(()=>ventana("otro",new Date()));
});
test("La recuperación solo importa las combinaciones pendientes de ese día y turno",()=>{
  const dia="2026-12-17";
  const todas=Object.entries(plan).flatMap(([tienda,lista])=>lista.map(categoria=>({dia,tienda,categoria,turno:17,run:12,respaldo:false})));
  assert.equal(todas.length,120);
  assert.equal(new Set(todas.map(x=>x.tienda+"/"+x.categoria)).size,120);
  const parcial=todas.filter(x=>x.tienda!=="jumbo"||x.categoria!=="mascotas");
  assert.deepEqual(pendientes("jumbo",parcial,dia,17),["mascotas"]);
  assert.deepEqual(pendientes("alvi",parcial,dia,17),[]);
  assert.equal(pendientes("alvi",parcial,dia,9).length,18);
  assert.equal(pendientes("alvi",parcial,"2026-12-18",17).length,18);
  parcial.push({dia,tienda:"jumbo",categoria:"mascotas",turno:17,run:13,respaldo:true});
  const t=estadoCargas(dia,parcial,new Date(dia+"T20:46Z"))[1];
  assert.deepEqual(t.faltan,[]);assert.equal(t.recuperadas,1);assert.equal(t.vencido,true);
  const r={event:"schedule",display_title:"Respaldo web 17:00",id:13,created_at:dia+"T20:46Z",conclusion:"success"};
  assert.equal(turnosDelDia(dia,[r],new Date(dia+"T21:00Z"))[1].estado,"Sin ejecución");
});
test("Reubicar productos de una tienda no oculta pérdidas reales ni cruza cadenas",()=>{
  const m=new Map(),dia="2026-12-17",inicio={cadena:"jumbo",categoria:"hielo"};
  const filas=[{...inicio,dia:"2026-12-16",total:5},{...inicio,dia,total:3}];
  const baja=()=>informeTurno(filas,dia,[],m)[0].categorias[0].baja;
  mover(m,inicio,{cadena:"alvi",categoria:"bebidas"},2);
  assert.equal(baja(),true);
  mover(m,inicio,{cadena:"jumbo",categoria:"bebidas"},1);
  assert.equal(baja(),true);
  mover(m,inicio,{cadena:"jumbo",categoria:"bebidas"},1);
  assert.equal(baja(),false);
});

test("La renovación que cruza medianoche no duplica el catálogo ni sirve ayer",async()=>{
  for(const falla of [false,true]){
    let dia="17",llamadas=0,terminar;
    const leer=cacheRenovable(()=>new Promise((ok,error)=>{
      llamadas++;
      terminar=f=>f?error(new Error("fallo")):ok(dia);
    }),100,200,()=>0,()=>dia);
    const antes=leer();
    dia="18";
    const visitas=[leer(),leer()];
    assert.equal(llamadas,1);
    terminar(falla);
    await antes.catch(()=>{});
    assert.equal(llamadas,2);
    terminar(false);
    assert.deepEqual(await Promise.all(visitas),["18","18"]);
    assert.equal(await leer(),"18");
    assert.equal(llamadas,2);
  }
});
import {variar} from "../src/catalogo.ts";
test("La portada ordena bajadas por porcentaje, sin botillería, juguetería ni tecnología, y con variedad de categorías",()=>{
  const g=agrupar([[
    lectura("w",269990,298990,{nombre:"Whisky 750 cc",categoria:"botilleria"}),
    lectura("t",26990,44990,{nombre:"Lego 1 un",categoria:"bebe"}),
    lectura("a",1290,1990,{nombre:"Arroz 1 kg",categoria:"despensa"}),
    lectura("b",990,1290,{nombre:"Fideos 400 g",categoria:"despensa"}),
    lectura("c",790,990,{nombre:"Harina 1 kg",categoria:"despensa"}),
    lectura("l",900,1000,{nombre:"Leche 1 L",categoria:"lacteos"})
  ]]);
  const general=destacados(g).bajadas.map(x=>x.p.nombre);
  assert.equal(general.includes("Whisky 750 cc"),false);
  assert.deepEqual(general,["Arroz 1 kg","Fideos 400 g","Leche 1 L"]);
  assert.deepEqual(paginaDestacada(g,"bajadas","","",1).items.map(x=>x.p.nombre),["Arroz 1 kg","Fideos 400 g","Leche 1 L","Harina 1 kg"]);
  assert.equal(paginaDestacada(g,"bajadas","bebe","",1).items[0].p.nombre,"Lego 1 un");
  assert.equal(paginaDestacada(g,"bajadas","botilleria","",1).items[0].p.nombre,"Whisky 750 cc");
  assert.deepEqual(variar([{p:{categoria:"x"}},{p:{categoria:"x"}},{p:{categoria:"x"}},{p:{categoria:"y"}}]).map(c=>c.p.categoria),["x","x","y","x"]);
});

import {categoriaBar,volumenBar} from "../src/bar.ts";
test("Mi Bar separa preparados y excluye alternativas sin alcohol",()=>{
  for(const n of ["Gin Patagon Berries 7° 473 cc","Ron con cola 350 ml","Gin Kantal lata 470 cc","Vodka Spirit 275 ml","Jack & Coke 350cc"])
    assert.equal(categoriaBar(n,"botilleria"),"Preparados");
  for(const n of ["Cerveza Lager 0,0°","Vino sin alcohol","Cerveza Budweiser Zero","Cerveza cero alcohol","Espumante Sinzero"])
    assert.equal(categoriaBar(n,"botilleria"),"");
  assert.equal(categoriaBar("TANQUERAY 43.1° 700CC","gin"),"Gin");
  assert.equal(categoriaBar("Gin + bebida","combo"),"Combos");
});
test("Mi Bar calcula volúmenes y evita dividir combos",()=>{
  assert.equal(volumenBar("Gin Bombay 1.750CC"),1750);
  assert.equal(volumenBar("Vodka Eristoff Original 37.5° 950 cc"),950);
  assert.equal(volumenBar("Cerveza 330 CC x24"),7920);
  assert.equal(volumenBar("Gin 700 cc + tónica 1 L"),null);
  assert.equal(volumenBar("Ron añejo"),null);
});
test("El catálogo general separa botillería y cervezas",()=>{
  const g=agrupar([["Gin seco 750 ml","Cerveza Lager 330 cc","Agua 1 L"].map((nombre,i)=>({
    id:String(i),nombre,url:"https://example.org/"+i,marca:null,categoria:"bebidas",precio:1100,disponibilidad:"publicado",observadoEn:"2026-12-19"
  }))]);
  assert.equal(consultar(g,new URLSearchParams()).total,1);
  assert.equal(consultar(g,new URLSearchParams("categoria=botilleria")).total,1);
  assert.equal(consultar(g,new URLSearchParams("categoria=cervezas")).total,1);
});

import {validarBar} from "../src/bar-atlas.ts";
test("Mi Bar rechaza capturas parciales, de otra fecha o de otro comercio",()=>{
  const dia="2026-12-20";
  const filas=Array.from({length:45},(_,i)=>({precio:12990,nombre:"Gin "+i,tipo:"gin",url:"https://www.kamadi.cl/productos/gin",observadoEn:dia}));
  assert.equal(validarBar("kamadi",dia,[...filas,...filas]).length,45);
  assert.throws(()=>validarBar("kamadi",dia,filas,100));
  assert.throws(()=>validarBar("kamadi",dia,filas.slice(0,8)));
  assert.throws(()=>validarBar("surfista",dia,filas));
  assert.throws(()=>validarBar("kamadi","2026-12-21",filas));
  assert.throws(()=>validarBar("kamadi",dia,[...filas,{...filas[0],precio:1}]));
});

test("Mi Bar identifica destilados fuera de Bebidas sin arrastrar cristalería ni alimentos",()=>{
  const g=agrupar([[["Pack Gin Tanqueray 43.1° 700 cc + Copa","snacks"],["Pack 4 un. Cóctel Gin Kantal 7° 470 cc","panaderia"],["Fernet 1 L","bebidas"],["Crema Whisky Baileys 750 cc","bebidas"],["Set 4 Copas Gin 660 ml","hogar"],["Ginger Ale 350 cc","bebidas"],["Salsa BBQ Whisky 400 g","despensa"]].map(([nombre,categoria],i)=>({...producto(String(i),2500,"Prueba",nombre),categoria}))]);
  assert.equal(consultar(g,new URLSearchParams("categoria=botilleria")).total,4);
  assert.equal(consultar(g,new URLSearchParams()).total,3);
});

test("Coca-Cola 3 L conserva un precio por tienda y no cruza retornables, packs o recetas",()=>{
  const gaseosa=(id,nombre,marca="Coca-Cola")=>({...producto(id,3000,marca,nombre),categoria:"bebidas",url:"https://example.org/"+id});
  const grupos=agrupar([
    [gaseosa("a","Bebida Coca-Cola Original 3 L"),gaseosa("b","Bebida Coca-Cola Zero 3 L"),gaseosa("c","Bebida Coca-Cola Light 3 L")],
    [gaseosa("d","Bebida Coca Cola original desechable 3 L","coca cola"),gaseosa("e","Bebida Coca Cola zero desechable 3 L","coca cola"),gaseosa("f","Bebida Coca Cola light desechable 3 L")],
    [gaseosa("g","Bebida Original Botella 3 L Coca-Cola","CocaCola"),gaseosa("h","Bebida Sin Azúcar Botella 3000 ml Coca-Cola","CocaCola"),
     gaseosa("i","Bebida Original Botella Retornable 3 L Coca-Cola"),gaseosa("j","Bebida Coca-Cola Original 2 L"),
     gaseosa("k","Pack 2 un. Bebida Coca-Cola Original 3 L"),gaseosa("l","Bebida Coca-Cola Original 3 L + Envase"),
     gaseosa("m","Bebida Coca-Cola Original sin cafeína 3 L")]
  ]);
  const ids=grupos.map(g=>g.ofertas.filter(Boolean).map(p=>p.id).join(""));
  assert.deepEqual(ids.sort(),["adg","beh","cf","i","j","k","l","m"]);
});

test("Coca-Cola 3 L reconoce denominaciones Zero sin mezclar otras recetas",()=>{
  const bebida=(id,nombre,marca="Coca-Cola")=>({...producto(id,2500,marca,nombre),categoria:"bebidas"});
  const grupos=agrupar([
    [bebida("a","Bebida Coca-Cola Zero 3 L")],
    [bebida("b","Bebida Coca Cola Cero Azúcar 3000 ml","Coca Cola")],
    [bebida("c","Bebida CocaCola Zero Azúcar 3 L","CocaCola")],
    [bebida("d","Bebida Coca-Cola Sin Azúcar Añadida 3 L")],
    [bebida("e","Bebida Coca-Cola Zero sin cafeína 3 L")]
  ]);
  assert.deepEqual(grupos.map(g=>g.ofertas.filter(Boolean).map(p=>p.id).join("")).sort(),["abc","d","e"]);
});

test("Lácteos y despensa comparan marca, medida y variante entre cadenas",()=>{
  const casos=[
    ["lacteos","Sur","Leche Entera Sur 1 L","Leche entera 1000 ml","Leche entera sin lactosa 1 L"],
    ["lacteos","Sur","Leche semidescremada 1 L","Leche semi descremada 1000 ml","Leche descremada 1 L"],
    ["lacteos","Sur","Leche entera sin lactosa 1 L","Leche entera libre de lactosa 1000 ml","Leche semidescremada sin lactosa 1 L"],
    ["lacteos","Sur","Leche entera sin lactosa 1 L","Leche deslactosada entera 1000 ml","Leche entera 1 L"],
    ["lacteos","Sur","Yogur frutilla 125 g","Yoghurt sabor frutilla pote 125 gr","Yogur vainilla 125 g"],
    ["lacteos","Sur","Yogur chocolate 125 g","Yogurt chocolate 125 g","Yogur chocolate light 125 g"],
    ["despensa","Campo","Arroz grado 1 1 kg","Arroz G1 bolsa 1000 g","Arroz grado 2 1 kg"],
    ["despensa","Campo","Fideos espagueti 400 g","Fideo espagueti bolsa 400 gr","Fideos espagueti integral 400 g"],
    ["despensa","Campo","Galletas chocolate 200 g","Galleta chocolate bolsa 0,2 kg","Galletas chocolate sin azúcar 200 g"]
  ];
  for(const [categoria,marca,a,b,c] of casos){
    const ficha=(id,nombre,m=marca)=>({...producto(id,1000,m,nombre),categoria});
    const grupos=agrupar([[ficha("a",a)],[ficha("b",b,marca.toUpperCase())],[ficha("c",c)],[ficha("d",a,"Otra")]]);
    const ids=grupos.map(g=>g.ofertas.filter(Boolean).map(p=>p.id).join("")).sort();
    assert.deepEqual(ids,["ab","c","d"],a+" / "+b+" / "+c);
  }
});

test("Las variantes conservan restricciones, tamaños y presentaciones incompatibles",()=>{
  for(const [categoria,a,b] of [
    ["lacteos","Leche entera 1 L","Leche entera 500 ml"],
    ["lacteos","Leche semidescremada 1 L","Pack 2 x 500 ml leche semidescremada"],
    ["lacteos","Yogur natural 125 g","Yogur vainilla 125 g"],
    ["despensa","Arroz grado 1 1 kg","Arroz grado 1 500 g"],
    ["despensa","Fideos 400 g","Fideos sin gluten 400 g"],
    ["bebidas","Jugo naranja sin azúcar 1 L","Jugo naranja sin azúcar añadida 1 L"],
    ["bebidas","Agua mineral con gas 1 L","Agua mineral sin gas 1 L"]
  ]){
    const grupos=agrupar([a,b].map((nombre,i)=>[{...producto(String(i),1000,"Sur",nombre),categoria}]));
    assert.equal(grupos.length,2,a+" / "+b);
  }
});

import {validarPaginaAlvi} from "../src/alvi.ts";
test("Alvi admite una variación mínima y rechaza listados parciales",()=>{
  assert.doesNotThrow(()=>validarPaginaAlvi(31,30,30));
  assert.throws(()=>validarPaginaAlvi(50,4,4));
  assert.throws(()=>validarPaginaAlvi(31,30,29));
  assert.throws(()=>validarPaginaAlvi(8,7,7));
  assert.throws(()=>validarPaginaAlvi(31,32,32));
});

test("Catálogo completo: une pasillos compatibles y conserva filtros e IDs",()=>{
  const a=producto("a",1500,"Costa","Galletas de chocolate Costa 0,2 kg");
  const b={...producto("b",1200,"COSTA","Galleta chocolate bolsa 200 gr"),categoria:"snacks"};
  const g=agrupar([[a],[b]]);
  assert.equal(g.length,1);
  assert.deepEqual(g[0].ofertas.map(x=>x.id),["a","b"]);
  for(const categoria of ["despensa","snacks"])assert.equal(consultar(g,new URLSearchParams({categoria})).total,1);
  for(const cambio of [{marca:"Otra"},{nombre:"Galleta chocolate 250 g"},{nombre:"Galleta chocolate sin azúcar 200 g"},
    {nombre:"Pack 2 x 100 g galleta chocolate"},{url:"https://example.org/galleta-210-gr"},{categoria:"mascotas"}])
    assert.equal(agrupar([[a],[{...b,...cambio}]]).length,2);
});
test("Variedades y presentaciones distintas se mantienen separadas",()=>{
  for(const [categoria,a,b] of [
    ["botilleria","Vino Gran Reserva 750 ml","Vino Reserva botella 750 cc"],
    ["lacteos","Yogur frutilla 120 g","Yogurt sabor frambuesa pote 120 g"],
    ["quesos","Queso gauda laminado 250 g","Queso gauda envasado trozo 250 g"],
    ["limpieza","Detergente líquido botella 1 L","Detergente líquido recarga 1 L"]
  ])assert.equal(agrupar([a,b].map((nombre,i)=>[{...producto(String(i),1000,"Marca",nombre),categoria}])).length,2);
});
test("Dentro de una tienda se exige revisión para equivalencias entre nombres distintos",()=>{
  const a=producto("a",800,"Sol","Galletas limón Sol 200 g");
  const b=producto("b",800,"Sol","Galleta limón bolsa 0,2 kg");
  const [g]=candidatos([a,b]);
  assert.ok(g);
  for(const estado of ["rechazado","aprobado"]){
    const lista=aplicarRevision([a,b],{[g.id]:{estado}});
    assert.equal(agrupar([lista]).length,estado==="aprobado"?1:2);
  }
  assert.equal(candidatos([a,{...b,marca:"Otra"}]).length,0);
  assert.equal(candidatos([a,{...b,nombre:"Galleta limón bolsa 250 g"}]).length,0);
});
