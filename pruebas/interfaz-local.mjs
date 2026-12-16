// Ejecutar con la aplicación local encendida. Solo usa un perfil temporal.
import { chromium } from "playwright";
import assert from "node:assert/strict";

const base = new URL(process.argv[2] ?? "http://127.0.0.1:3000/");
assert.ok(["localhost","127.0.0.1"].includes(base.hostname),"Usa el servidor local");
const browser = await chromium.launch({channel:"chrome"});
try {
  const pagina = await browser.newPage({viewport:{width:390,height:844},serviceWorkers:"block"});
  const errores = [];
  pagina.on("pageerror",e=>errores.push(e.message));
  async function abrir(ruta,selector){
    await pagina.goto(new URL(ruta,base).href,{waitUntil:"domcontentloaded"});
    await pagina.waitForSelector(selector);
    assert.ok(await pagina.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),ruta);
  }
  await abrir("/mayorista","#lista article, #estado");
  await pagina.waitForFunction(()=>!document.querySelector("#estado").textContent.startsWith("Consultando"));
  assert.doesNotMatch(await pagina.innerText("#estado"),/No pudimos/);
  const ficha=pagina.locator("#lista article").first();
  if(await ficha.count()){
    await ficha.getByText("+",{exact:true}).click();
    const monto=(await ficha.locator(".costo strong").innerText()).split(" ")[0];
    await ficha.locator(".agregar").click();
    await pagina.reload({waitUntil:"domcontentloaded"});
    await pagina.click("#abrir");
    await pagina.waitForSelector("#lineas .linea");
    assert.equal(await pagina.innerText("#totales strong"),"Total "+monto);
    await pagina.click("#lineas button");
    await pagina.click("#cerrar");
  }
  await abrir("/sucursales.html",".canal");
  const canales=await pagina.locator(".canal").evaluateAll(nodos=>nodos.map(n=>({
    url:n.querySelector("a").href, total:n.querySelector("p").textContent.split(" ")[0]
  })));
  assert.ok(canales.length);
  const fuentes=canales.map(c=>new URL(c.url).searchParams.get("tiendas"));
  assert.ok(fuentes.every(o=>o.endsWith("-web")));
  assert.equal(new Set(fuentes).size,fuentes.length);
  for(const {url,total} of canales){
    await abrir(url,"body.cargada");
    assert.equal((await pagina.innerText("#estado")).split(" ")[0],total);
  }
  await abrir("/catalogo.html?origen=collao","#lista article");
  assert.equal(new URL(pagina.url()).searchParams.get("tiendas"),"santa-isabel-web");
  await pagina.fill("#buscar","arroz");
  await pagina.keyboard.press("Enter");
  await pagina.waitForURL(/buscar=arroz/);
  const enlace=pagina.url(), cuenta=await pagina.innerText("#estado");
  await abrir(enlace,"#lista article");
  assert.equal(await pagina.innerText("#estado"),cuenta);
  await abrir("/cervezas","#lista article");
  await pagina.locator("#rapidos button").first().click();
  await pagina.waitForURL(/estilo=/);
  const filtro=pagina.url();
  await pagina.click("#movil a[href='/sucursales.html']");
  await pagina.goBack();
  await pagina.waitForSelector("#lista article");
  assert.equal(pagina.url(),filtro);
  await abrir("/referencia.html","#informe:not([hidden])");
  assert.match(await pagina.innerText(".tipo-canasta [aria-current]"),/Universal/);
  assert.equal(await pagina.locator("#resultados article").count(),5);
  await pagina.click('.tipo-canasta a[href="?canasta=original"]');
  await pagina.waitForSelector("#detalle tr");
  assert.match(await pagina.innerText("#detalle"),/Robinson Crusoe/);
  await pagina.click('.tipo-canasta a[href="?canasta=universal"]');
  await pagina.waitForSelector("#detalle tr");
  assert.match(await pagina.innerText("#detalle"),/Porotos negros Banquete/);
  if(await pagina.locator("#dia option").count()>1){
    const [dia]=await pagina.selectOption("#dia",{index:1});
    await pagina.getByRole("link",{name:"Original",exact:true}).click();
    await pagina.waitForSelector("#detalle tr");
    assert.equal(await pagina.inputValue("#dia"),dia);
    await abrir("/referencia.html","#informe:not([hidden])");
  }
  const totales=await pagina.locator("#resultados b").allTextContents();
  const numeros=totales.map(s=>Number(s.replace(/\D/g,""))||Infinity);
  assert.equal(numeros[0],Math.min(...numeros));
  if(numeros.filter(Number.isFinite).length>=2)assert.ok(await pagina.locator("#resultados article").first().locator("strong").isVisible());
  const salto=pagina.locator("#resultados button").first();
  if(await salto.count()){
    const dia=(await salto.innerText()).split(" · ").at(-1).split("/").reverse().join("-");
    await salto.click();
    assert.equal(await pagina.inputValue("#dia"),dia);
  }
  await pagina.setViewportSize({width:320,height:720});
  for(const [ruta,selector] of [["/proyecto.html","main"],["/sucursales.html",".canal"],["/referencia.html","#detalle tr"],["/","#accesos button"]])await abrir(ruta,selector);
  for(const ruta of ["/robots.txt","/sitemap.xml"])assert.equal((await pagina.request.get(new URL(ruta,base).href)).status(),200);
  await pagina.waitForFunction(()=>document.querySelector("#ultimo-total").textContent!=="Compara precios en cinco tiendas");
  if(Number.isFinite(numeros[0]))assert.equal(Number((await pagina.innerText("#ultimo-total")).split(" en ")[0].replace(/\D/g,"")),numeros[0]);
  await abrir("/?catalogo=1","#lista article");
  await pagina.locator("#lista .corazon").first().click();
  await pagina.click("#fav-movil");
  await pagina.waitForURL(/favoritos=1/);
  await abrir(pagina.url(),"#lista article");
  assert.equal(await pagina.locator("#lista article").count(),1);
  await pagina.click("#fav-movil");
  await pagina.waitForFunction(()=>!location.search.includes("favoritos=1"));
  await pagina.route("**/api/portada",r=>r.fulfill({status:503}),{times:1});
  await abrir("/","#reintentar");
  await pagina.click("#reintentar");
  await pagina.waitForSelector("#accesos button");
  assert.deepEqual(errores,[]);
  console.log("Verificados",canales.length,"canales, enlaces, filtros, informe, ancho móvil y rutas SEO.");
} finally {
  await browser.close();
}
