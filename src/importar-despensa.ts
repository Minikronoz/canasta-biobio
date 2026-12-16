import {Paginacion} from "./paginacion.js";
import {AccesoPendiente,revisarAcceso} from "./acceso.js";
import {categoriaDe, ruta, muestra} from "./categorias.js";
import { leerRetiro } from "./leer-retiro.js";
import { load } from "cheerio/slim";
import { guardarDespensa } from "./guardar-despensa.js";
import process from "node:process";
import { z } from "zod";

const modo = process.argv.slice(2).find(a=>!a.startsWith("--categoria=") && a!=="--prueba" && a!=="--muestra");
const santaIsabel = modo === "--collao" || modo === "--santaisabel-web";
const webGeneral = modo === "--jumbo-web" || modo === "--santaisabel-web";
const cadena = santaIsabel ? "santa-isabel" : "jumbo";
const dominio = santaIsabel ? "https://www.santaisabel.cl" : "https://www.jumbo.cl";
const seccion=categoriaDe(process.argv);
const destinoPasillo:Record<string,string>={yoghurt:"lacteos",mantequillas:"lacteos",cultivadas:"lacteos",manjar:"postres",helados:"congelados",hamburguesas:"congelados",apanados:"congelados",pulpas:"congelados",comidas:"congelados",churrascos:"congelados",hielo:"congelados",parrilleros:"cecinas",encurtidos:"despensa"};
const categoria=destinoPasillo[seccion]??seccion;
const fuente = dominio+"/"+ruta(cadena,seccion);
const nombreLocal = webGeneral ? cadena+" web general" : santaIsabel ? "Santa Isabel Collao" : "Jumbo Hualpén";
const precioCLP = z.union([z.number(), z.string().regex(/^\d+$/)])
  .transform(Number).pipe(z.number().int().positive());

const listado = z.object({
  numberOfItems: z.number().int().positive(),
  itemListElement: z.array(z.object({
    item: z.object({
      "@type": z.literal("Product"),
      url: z.url().refine(url => new URL(url).origin === dominio),
      name: z.string().trim().min(1),
      image: z.string().nullish(),
      brand: z.object({ name: z.string() }).nullish(),
      offers: z.object({
        priceCurrency: z.literal("CLP"),
        price: precioCLP.nullish(),
        availability: z.string().nullish(),
      }).nullish(),
    }),
  })).min(1),
});

async function solicitarPagina(url:string) {
  for (let intento=0;;intento++) {
    try {
      const respuesta=await fetch(url,{signal:AbortSignal.timeout(45000)});
      if (intento>=3 || ![502,503,504].includes(respuesta.status)) return respuesta;
      await respuesta.body?.cancel();
      console.warn("HTTP",respuesta.status,"en",url);
    } catch(error) {
      if(intento>=3) throw error;
    }
    console.warn("Reintento",intento+1,"en",url);
    await new Promise(resolve=>setTimeout(resolve,2500 * 2**intento));
  }
}

async function* paginasWeb(destino:string,control:Paginacion) {
  let total = 0, ultima = 1;
  for (let pagina=1; pagina<=ultima; pagina++) {
    const numero = destino==="ultima" && total ? ultima : pagina;
    const url = numero===1 ? fuente : fuente+"?page="+numero;
    if (numero>1) await new Promise(resolve=>setTimeout(resolve,600));
    const respuesta = await solicitarPagina(url);
    if (respuesta.status===404 && numero===ultima && numero>1 && destino==="todas" && total-40*(numero-1)<=2) {
      console.warn("::warning::Última página enlazada sin contenido (404) "+url);
      break;
    }
    revisarAcceso(respuesta.status,"");
    if (respuesta.redirected && new URL(respuesta.url).pathname!==new URL(fuente).pathname)throw Error("La tienda redirigió a otro pasillo");
    if (!respuesta.ok) throw Error(cadena+" HTTP "+respuesta.status+" en "+url);
    const html=await respuesta.text();
    const $=load(html);
    revisarAcceso(respuesta.status,$("title").text());
    const cantidad=Number($("[data-cnstrc-browse]").first().attr("data-cnstrc-num-results"));
    const {paginas,esperadas}=control.actualizar(cantidad,numero);
    if(!esperadas)break;
    total=cantidad;
    ultima=paginas;
    const recibidas=$('[data-cnstrc-browse][data-cnstrc-result-page="'+numero+'"] [data-cnstrc-item-id]').length;
    if (!recibidas || recibidas>40)
      throw Error("Página web incompleta o incorrecta en "+url);
    if(recibidas!==esperadas) console.warn("::warning::Tarjetas "+recibidas+" de "+esperadas+" en "+url);
    if(destino==="ultima" && numero!==ultima) continue;
    yield {html,numero,url,total,recibidas};
    if(destino!=="todas") return;
  }
}

function leerPagina(html: string, regional: boolean) {
  const $ = load(html);
  for (const script of $('script[type="application/ld+json"]').toArray()) {
    const datos = JSON.parse($(script).text());
    if (datos?.["@type"] !== "ItemList") continue;
    const lista = listado.parse(datos);
    const items = lista.itemListElement.map(entrada => entrada.item);
    if (items.length !== lista.numberOfItems || new Set(items.map(i => i.url)).size !== items.length) {
      throw new Error("Listado incompleto o con URLs duplicadas.");
    }
    const referencias = new Map<string, number>();
    for (const tarjeta of $('[data-cnstrc-browse] [data-cnstrc-item-id]').toArray()) {
      const nodo = $(tarjeta);
      const href = nodo.find('a[href$="/p"]').first().attr("href");
      const precio = Number(nodo.attr("data-cnstrc-item-price"));
      if (!href || !(precio > 0)) continue;
      for (const etiqueta of nodo.find(".ppum-price-container").toArray()) {
        const principal = $(etiqueta).prev().clone();
        principal.children().remove();
        const monto = principal.text().trim().match(/^\$\s*([\d.]+)$/);
        const unidad = $(etiqueta).text().trim().match(/^\$\s*([\d.]+)\s*(?:x|\/)\s*(?:l|lt|litro)$/i);
        if (monto && unidad && Number(monto[1]!.replaceAll(".", "")) === precio) {
          referencias.set(new URL(href, fuente).href, Number(unidad[1]!.replaceAll(".", "")));
          break;
        }
      }
    }
    if (regional) {
      const tarjetas = new Map<string, { precio: number | null, stock: boolean }>();
      for (const tarjeta of $('[data-cnstrc-browse] [data-cnstrc-item-id]').toArray()) {
        const nodo = $(tarjeta);
        const enlace = nodo.find('a[href$="/p"]').first().attr("href");
        const impresion = nodo.closest("[data-gtm-impression]").attr("data-gtm-impression");
        if (!enlace || !impresion) continue;
        const stock = JSON.parse(impresion).stock;
        if (typeof stock !== "boolean") continue;
        const precio = nodo.attr("data-cnstrc-item-price");
        tarjetas.set(new URL(enlace, fuente).href, { precio: precio ? Number(precio) : null, stock });
      }
      for (const item of items) {
        const tarjeta = tarjetas.get(new URL(item.url, fuente).href);
        const estado = item.offers?.availability?.split("/").pop();
        if (!tarjeta || tarjeta.precio !== (item.offers?.price ?? null)
          || estado !== (tarjeta.stock ? "InStock" : "OutOfStock")) {
          throw new Error("La tarjeta y el JSON difieren para " + item.url);
        }
      }
      console.log(nombreLocal + ": precios y disponibilidad contrastados en", items.length, "tarjetas.");
    }
    return items.map(item => ({ ...item, precioLitroPublicado: referencias.get(new URL(item.url, fuente).href) ?? null }));
  }
  throw new Error("El sitio no entregó el listado de productos esperado.");
}

async function importar() {
  const uri = process.env["MONGODB_URI"];
  const prueba = process.argv.includes("--prueba") || process.argv.includes("--muestra");
  if (!prueba && !uri) throw new Error("Falta MONGODB_URI en .env.");
  const args = process.argv.slice(2).filter(a=>!a.startsWith("--categoria=") && a!=="--prueba" && a!=="--muestra");
  const regional = args[0] === "--hualpen" || args[0] === "--collao";
  const destino = args[1] ?? "1";
  if ((!regional && !webGeneral && args.length) || (webGeneral && !["1","todas","ultima"].includes(destino)) || args.length > 2 || (destino !== "todas" && destino !== "ultima" && !/^[1-9]\d*$/.test(destino))) {
    throw new Error("Uso: importar [--hualpen|--collao|--jumbo-web|--santaisabel-web] [1|ultima|todas]");
  }
  const contexto = regional ? { alcance: "sucursal", sucursalId: santaIsabel ? "santa-isabel-collao" : "jumbo-hualpen" } : { alcance: "web", sucursalId: null };
  const control=new Paginacion(40);
  const paginas = regional
    ? leerRetiro(fuente, nombreLocal, destino === "ultima" || destino === "todas" ? destino : Number(destino))
    : paginasWeb(destino,control);
  type Item = ReturnType<typeof leerPagina>[number];
  const unicos = new Map<string, Item & { pagina: number, fuente: string, observadoEn: Date }>();
  let tarjetas = 0, anunciados=0;
  for await (const pagina of paginas) {
    const items = leerPagina(pagina.html, regional || webGeneral);
    if ("total" in pagina && typeof pagina.total==="number" && "recibidas" in pagina) {
      anunciados=pagina.total;
      if(items.length!==pagina.recibidas) throw Error("Difieren JSON y tarjetas en "+pagina.url);
    }
    const antes=unicos.size;
    const observadoEn = new Date();
    for (const item of items) {
      const previo=unicos.get(item.url);
      if(previo && (previo.offers?.price!==item.offers?.price || previo.offers?.availability!==item.offers?.availability))
        throw Error("Precio o disponibilidad contradictorios en página "+pagina.numero);
      unicos.set(item.url, { ...item, pagina: pagina.numero, fuente: pagina.url, observadoEn });
    }
    if(webGeneral && unicos.size===antes)throw Error("Página repetida "+pagina.numero);
    tarjetas += items.length;
    console.log("Página", pagina.numero, "| Productos distintos acumulados:", unicos.size);
  }
  const items = [...unicos.values()];
  if (webGeneral && destino==="todas") {
    console.log("Anunciados",anunciados,"| Tarjetas",tarjetas,"| Únicos",items.length);
    control.comprobar(items.length);
  }
  if (!items.some(item => Number(item.offers?.price) > 0 && (!webGeneral || item.offers?.availability?.endsWith("/InStock")))) throw new Error("Sin precios en " + nombreLocal);
  if (prueba) {
    muestra(webGeneral?cadena+"-web":santaIsabel?"collao":regional?"hualpen":"web",categoria,items);
    console.log(nombreLocal, "| Con precio:", items.filter(item => item.offers?.price).length);
    return;
  }
  await guardarDespensa(uri!, cadena, contexto, items, tarjetas, categoria);
}

importar().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message.replace(/mongodb(?:\+srv)?:\/\/\S+/gi, "[conexión privada]") : "Falló la importación.");
  process.exitCode = error instanceof AccesoPendiente ? 42 : 1;
});
