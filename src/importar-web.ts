import {Paginacion} from "./paginacion.js";
import {AccesoPendiente,revisarPagina} from "./acceso.js";
import {rutasCuenta,seccion} from "./rutas-web.js";
import {importarListado} from "./listado-web.js";
import {chromium} from "playwright";
import {load} from "cheerio/slim";
import {readFileSync} from "node:fs";
import process from "node:process";
import {z} from "zod";
import {categoriaDe,muestra} from "./categorias.js";
import {guardarDespensa} from "./guardar-despensa.js";

const sitios={
  acuenta:"https://www.acuenta.cl/ca/despensa/05",
  lider:"https://super.lider.cl/content/despensa/46589040",
  tottus:"https://www.tottus.cl/tottus-cl/lista/CATG27055/Despensa"
};
const tienda=z.enum(["acuenta","lider","tottus"]).parse(process.argv[2]);
const [categoria,ruta]=tienda==="acuenta"?seccion(rutasCuenta,process.argv):[categoriaDe(process.argv),""];
const fuente=tienda==="acuenta"?"https://www.acuenta.cl/ca/"+ruta:sitios[tienda];
const html=process.argv.find(a=>a.startsWith("--html="))?.slice(7);
const guardar=process.argv.includes("--guardar");
const uri=process.env["MONGODB_URI"];
const articulo=z.object({
  name:z.string().trim().min(2),url:z.url().refine(v=>new URL(v).origin===new URL(fuente).origin),
  image:z.url().refine(v=>v.startsWith("https://")).nullable(),brand:z.object({name:z.string()}).nullable(),
  offers:z.object({price:z.number().int().positive(),availability:z.literal("InStock")})
});
const normalizar=(s:string)=>s.normalize("NFD").replace(/[\u0300-\u036f'’]/g,"").toLowerCase().trim();
function leer(documento:string,marcas:string[]){
  const $=load(documento);
  const datos:z.infer<typeof articulo>[]=[];
  if(tienda==="acuenta"){
    for(const a of $("a.containerCard[href^='/p/']").toArray()){
      const tarjeta=$(a);
      const precio=tarjeta.find(".base__price").first().text().trim();
      if(!/^\$\s*\d+(\.\d{3})*$/.test(precio)||!tarjeta.parent().find("button:enabled").toArray().some(b=>$(b).text().trim()==="Agregar"))continue;
      const img=tarjeta.find("img").first();
      const src=img.attr("src");
      const name=img.attr("alt")??"";
      const marca=marcas.find(m=>normalizar(name).endsWith(" "+normalizar(m)));
      datos.push(articulo.parse({name,url:new URL(tarjeta.attr("href")!,fuente).href,
        image:src?.startsWith("https://")?src:null,brand:marca?{name:marca}:null,
        offers:{price:Number(precio.replace(/[^0-9]/g,"")),availability:"InStock"}}));
    }
  }else{
    // Solo ofertas unitarias en CLP con disponibilidad explícita en la ficha pública.
    function visitar(v:unknown){
      if(Array.isArray(v)){v.forEach(visitar);return}
      if(!v||typeof v!=="object")return;
      const p=v as Record<string,unknown>;
      if(p["@type"]!=="Product"){for(const key of ["@graph","itemListElement","item","mainEntity"])visitar(p[key]);return}
      const oferta=z.object({priceCurrency:z.literal("CLP"),price:z.union([z.number(),z.string().regex(/^\d+(\.0+)?$/)]),
        availability:z.string().regex(/^(https?:\/\/schema.org\/)?InStock$/),url:z.string().optional()})
        .safeParse(Array.isArray(p["offers"])&&p["offers"].length===1?p["offers"][0]:p["offers"]);
      if(!oferta.success)return;
      const link=p["url"]??oferta.data.url??$('link[rel="canonical"]').attr("href");
      if(typeof link!=="string"||!(/\/(ip|product|articulo)\//.test(link)))return;
      const brand=typeof p["brand"]==="string"?{name:p["brand"]}:p["brand"]??null;
      const image=Array.isArray(p["image"])?p["image"][0]:p["image"];
      datos.push(articulo.parse({name:p["name"],brand,image:typeof image==="string"?image:null,
        url:new URL(link,fuente).href,offers:{price:Number(oferta.data.price),availability:"InStock"}}));
    }
    for(const n of $('script[type="application/ld+json"]').toArray())visitar(JSON.parse($(n).text()));
  }
  if(!datos.length)throw Error("Sin ofertas verificables. Revisa la ficha o la verificación humana.");
  return datos;
}
async function importar(){
  if(!html && tienda!=="acuenta" && categoria!=="despensa")throw Error("Indica --html con la ficha de esta categoría");
  if(!html && tienda!=="acuenta")return importarListado(tienda);
  if(guardar && (process.argv.includes("--muestra")||process.argv.includes("--prueba")||!uri||html||tienda!=="acuenta"))throw Error("Solo se admite guardar aCuenta en vivo con MongoDB configurado");
  const navegador=html?null:await chromium.launch({channel:"chrome"});
  try{
    const p=await navegador?.newPage({locale:"es-CL"});
    if(p)await revisarPagina(p,await p.goto(fuente,{waitUntil:"domcontentloaded"}));
    const control=new Paginacion(50,5000);
    let anunciados=0;
    let marcas:string[]=[];
    if(p && tienda==="acuenta"){
      await p.locator("a.containerCard").first().waitFor();
      const contador=await p.getByText(/^\([\d.]+\)$/).first().innerText();
      anunciados=Number(contador.replace(/\D/g,""));
      if(!anunciados || new URL(p.url()).pathname!==new URL(fuente).pathname)throw Error("Categoría o total inesperado");
      control.actualizar(anunciados,1);
      await p.getByText("Marca",{exact:true}).first().click();
      const mas=p.getByText("Ver más",{exact:true}).first();
      if(await mas.isVisible())await mas.click();
      marcas=await p.locator("label:has(input[type=checkbox])").evaluateAll(labels=>
        labels.map(l=>l.textContent?.trim().match(/^(.+) \(\d+\)$/)?.[1]??"").filter(Boolean).sort((a,b)=>b.length-a.length));
    }
    const lista=[];
    const urls=new Set<string>();
    for(let pagina=1;;pagina++){
      if(p && tienda==="acuenta")await p.locator("a.containerCard .base__price").first().waitFor();
      if(p)await p.waitForLoadState("load");
      if(p && anunciados){
        const contador=await p.getByText(/^\([\d.]+\)$/).first().innerText();
        anunciados=Number(contador.replace(/\D/g,""));
        const {esperadas:cantidad}=control.actualizar(anunciados,pagina);
        if(cantidad<=0)throw Error("Página adicional inesperada");
        await p.locator("a.containerCard .base__price").nth(cantidad-1).waitFor({timeout:12000});
      }
      const items=leer(html?readFileSync(html,"utf8"):await p!.content(),marcas);
      if(p && tienda==="acuenta" && items.length!==await p.locator("a.containerCard").count())
        throw Error("Hay tarjetas sin precio individual o disponibilidad verificable en página "+pagina);
      for(const item of items){
        if(urls.has(item.url))throw Error("Página repetida o duplicado en página "+pagina);
        urls.add(item.url);
        lista.push({...item,pagina,fuente:p?.url()??item.url,observadoEn:new Date(),precioLitroPublicado:null});
      }
      console.log(tienda,pagina,items.length,"precios web verificados");
      if(!p||tienda!=="acuenta"||(!guardar&&!process.argv.includes("--todas")))break;
      const siguiente=p.locator(".ant-pagination-next");
      if(lista.length===anunciados)break;
      if(await siguiente.count()!==1)throw Error("Paginación ausente");
      if(await siguiente.getAttribute("aria-disabled")==="true"||await siguiente.locator("button").isDisabled())break;
      if(pagina>=100)throw Error("Revisar paginación");
      await siguiente.click();
      await p.waitForFunction(primero=>document.querySelector<HTMLAnchorElement>("a.containerCard")?.href &&
        document.querySelector<HTMLAnchorElement>("a.containerCard")?.href!==primero,items[0]!.url);
    }
    if(p && (guardar||process.argv.includes("--todas"))){
      control.comprobar(lista.length);
      if(lista.length!==anunciados)throw Error("Cobertura incompleta "+lista.length+" de "+anunciados);
    }
    muestra(tienda+"-web",categoria,lista);
    if(guardar)await guardarDespensa(uri!,tienda,{alcance:"web",sucursalId:null},lista,lista.length,categoria);
  }finally{await navegador?.close()}
}
importar().catch(e=>{console.error(e instanceof Error?e.message.replace(/mongodb(\+srv)?:\/\/\S+/gi,"[privado]"):"Error");process.exitCode=e instanceof AccesoPendiente?42:1});
