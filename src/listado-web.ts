import {chromium} from "playwright";
import {load} from "cheerio/slim";
import {guardarDespensa} from "./guardar-despensa.js";
import {muestra} from "./categorias.js";

const tiendas={lider:"https://super.lider.cl/content/despensa/46589040",tottus:"https://www.tottus.cl/tottus-cl/lista/CATG27055/Despensa"};
type Tienda=keyof typeof tiendas;

export function extraer(tienda:Tienda,html:string,pagina:number) {
  const $=load(html);
  const tottus=tienda==="tottus";
  const base=new URL(tiendas[tienda]);
  const fichas=$(tottus?".pod:has(.pod-subTitle)":'a[href*="/ip/"]').toArray();
  const items=[];
  for(const f of fichas) {
    const card=tottus?$(f):$(f).parent();
    const a=tottus?(card.is("a")?card:card.find('a[href*="/articulo/"]').first()):$(f);
    const url=new URL(a.attr("href")??"",base);
    if((url.origin!==base.origin && (tottus||url.origin!=="https://www.lider.cl")) || url.username || url.password ||
      !(tottus?/^\/tottus-cl\/articulo\/\d+\//:/^\/ip\//).test(url.pathname))continue;
    url.search="";url.hash="";
    const texto=card.clone().find("script,style").remove().end().text().replace(/\s+/g," ");
    if(/agotado|sin stock|no disponible|exclusivo con|precio con tarjeta/i.test(texto))continue;
    const name=(tottus?card.find(".pod-subTitle").first().text():a.text()).trim();
    const marca=card.find(tottus?".pod-title":'[data-automation-id="product-brand"],[data-testid="product-brand"]').first().text().trim();
    const img=card.find("img").first().attr("src");
    const image=img?.startsWith("//")?"https:"+img:img?.startsWith("https://")?img:null;
    let monto:string|undefined;
    if(tottus){
      if(!card.find(".add-to-cart-button:not([disabled]):not([aria-disabled=true]):not([aria-disabled=true])").length || !/Por\s*Tottus/i.test(texto))continue;
      const precio=card.find(".prices-0");
      if(precio.length!==1 || precio.find(".pod-previousPrice").length)continue;
      monto=precio.text().trim().match(/^\$\s*([\d.]+)\s*UN\b/i)?.[1] ??
        precio.text().trim().match(/^\$\s*([\d.]+)\s*UN(?=\d)/i)?.[1];
    }else{
      if(!card.find('button:not([disabled])').toArray().some(b=>/agregar|añadir/i.test($(b).text()+" "+$(b).attr("aria-label"))))continue;
      if((texto.match(/precio actual/gi)??[]).length!==1)continue;
      monto=texto.match(/precio actual\s*\$\s*([\d.]+)/i)?.[1];
    }
    if(!monto || !/^\d{1,3}(?:\.\d{3})*$|^\d+$/.test(monto) || !name)continue;
    const price=Number(monto.replaceAll(".",""));
    if(!Number.isSafeInteger(price)||price<=0)continue;
    items.push({name,url:url.href,brand:marca?{name:marca}:null,image,offers:{price,availability:"InStock"},
      precioLitroPublicado:null,pagina,fuente:url.href,observadoEn:new Date()});
  }
  return {items,total:fichas.length};
}

export async function importarListado(tienda:Tienda){
  const guardar=process.argv.includes("--guardar");
  if(guardar && tienda==="lider")throw Error("Líder solo admite pruebas hasta verificar el catálogo completo.");
  const todas=guardar||process.argv.includes("--todas");
  const visible=process.argv.includes("--visible");
  const uri=process.env.MONGODB_URI;
  if(guardar&&(!uri||process.argv.some(arg=>["--prueba","--muestra"].includes(arg))))throw Error("Configuración de guardado inválida");
  const b=await chromium.launch({channel:"chrome",headless:!visible});
  try{
    const p=await b.newPage({locale:"es-CL",timezoneId:"America/Santiago"});
    await p.goto(tiendas[tienda],{waitUntil:"domcontentloaded",timeout:60000});
    const tottus=tienda==="tottus";
    const selector=tottus?".pod .pod-subTitle":'a[href*="/ip/"]';
    const lista=new Map<string,ReturnType<typeof extraer>["items"][number]>();
    let tarjetas=0,anunciados=0;
    for(let n=1;;n++){
      await p.locator(selector).first().waitFor({timeout:20000}).catch(async()=>{
        const titulo=(await p.title()).slice(0,70);
        throw Error(tienda+" sin tarjetas en página "+n+" ("+titulo+"). Se conserva el historial anterior.");
      });
      await p.waitForTimeout(2000);
      if(new URL(p.url()).origin!==new URL(tiendas[tienda]).origin)throw Error("Dominio inesperado");
      if(n===1&&tottus)anunciados=Number((await p.locator("body").innerText()).match(/Resultados\s*\(([\d.]+)\)/i)?.[1]?.replaceAll(".",""));
      const {items,total}=extraer(tienda,await p.content(),n);
      console.log(tienda,n,items.length,"precios unitarios de",total,"tarjetas",items[0]?.name,items[0]?.offers.price,items[0]?.brand);
      if(!items.length||items.length<total*0.7)throw Error("Cobertura de ofertas insuficiente");
      const antes=lista.size;
      for(const item of items){
        const anterior=lista.get(item.url);
        if(anterior && anterior.offers.price!==item.offers.price)throw Error("Precios incompatibles para "+item.name);
        lista.set(item.url,item);
      }
      if(lista.size===antes)throw Error("Página repetida");
      tarjetas+=total;
      if(!todas)break;
      const next=p.locator(tottus?"#testId-pagination-bottom-arrow-right":'a[rel="next"],a[aria-label*="siguiente" i],button[aria-label*="siguiente" i]').first();
      if(!await next.count()||await next.isDisabled()||await next.getAttribute("aria-disabled")==="true"){
        if(n===1||tottus&&(!anunciados||tarjetas<anunciados*0.95))throw Error("Paginación incompleta");
        break;
      }
      if(n>=100)throw Error("Revisar paginación");
      const anterior=p.url();
      await next.click({timeout:10000});
      await p.waitForURL(u=>u.href!==anterior,{timeout:20000});
      await p.waitForLoadState("domcontentloaded");
    }
    const datos=[...lista.values()];
    console.log(tienda,datos.length,"productos únicos",anunciados,"anunciados");
    muestra(tienda+"-web","despensa",datos);
    if(guardar)await guardarDespensa(uri!,tienda,{alcance:"web",sucursalId:null},datos,tarjetas);
  }finally{await b.close()}
}
