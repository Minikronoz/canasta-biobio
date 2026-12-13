import {categoriaDe, ruta, muestra} from "./categorias.js";
import { leerRetiro } from "./leer-retiro.js";
import { load } from "cheerio/slim";
import { guardarDespensa } from "./guardar-despensa.js";
import process from "node:process";
import { z } from "zod";

const santaIsabel = process.argv[2] === "--collao";
const cadena = santaIsabel ? "santa-isabel" : "jumbo";
const dominio = santaIsabel ? "https://www.santaisabel.cl" : "https://www.jumbo.cl";
const categoria=categoriaDe(process.argv);
const fuente = dominio+"/"+ruta(cadena,categoria);
const nombreLocal = santaIsabel ? "Santa Isabel Collao" : "Jumbo Hualpén";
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

async function descargarWeb() {
  const respuesta = await fetch(fuente, { signal: AbortSignal.timeout(30000) });
  if (!respuesta.ok) throw new Error("Jumbo devolvió HTTP " + respuesta.status);
  return respuesta.text();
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
        const tarjeta = tarjetas.get(item.url);
        const estado = item.offers?.availability?.split("/").pop();
        if (!tarjeta || tarjeta.precio !== (item.offers?.price ?? null)
          || estado !== (tarjeta.stock ? "InStock" : "OutOfStock")) {
          throw new Error("La tarjeta local y el JSON difieren para " + item.url);
        }
      }
      console.log(nombreLocal + ": precios y disponibilidad contrastados en", items.length, "tarjetas.");
    }
    return items.map(item => ({ ...item, precioLitroPublicado: referencias.get(item.url) ?? null }));
  }
  throw new Error("El sitio no entregó el listado de productos esperado.");
}

async function importar() {
  const uri = process.env["MONGODB_URI"];
  const prueba = process.argv.includes("--prueba") || process.argv.includes("--muestra");
  if (!prueba && !uri) throw new Error("Falta MONGODB_URI en .env.");
  const args = process.argv.slice(2).filter(a=>!a.startsWith("--categoria=") && a!=="--prueba" && a!=="--muestra");
  const regional = args[0] === "--hualpen" || santaIsabel;
  const destino = args[1] ?? "1";
  if ((!regional && args.length) || args.length > 2 || (destino !== "todas" && destino !== "ultima" && !/^[1-9]\d*$/.test(destino))) {
    throw new Error("Uso: importar [--hualpen|--collao [número|ultima|todas]]");
  }
  const contexto = regional ? { alcance: "sucursal", sucursalId: santaIsabel ? "santa-isabel-collao" : "jumbo-hualpen" } : { alcance: "web", sucursalId: null };
  const paginas = regional
    ? leerRetiro(fuente, nombreLocal, destino === "ultima" || destino === "todas" ? destino : Number(destino))
    : [{ html: await descargarWeb(), numero: 1, url: fuente }];
  type Item = ReturnType<typeof leerPagina>[number];
  const unicos = new Map<string, Item & { pagina: number, fuente: string, observadoEn: Date }>();
  let tarjetas = 0;
  for await (const pagina of paginas) {
    const items = leerPagina(pagina.html, regional);
    const observadoEn = new Date();
    for (const item of items) {
      unicos.set(item.url, { ...item, pagina: pagina.numero, fuente: pagina.url, observadoEn });
    }
    tarjetas += items.length;
    console.log("Página", pagina.numero, "| Productos distintos acumulados:", unicos.size);
  }
  const items = [...unicos.values()];
  if (!items.some(item => Number(item.offers?.price) > 0)) throw new Error("Sin precios en " + nombreLocal);
  if (prueba) {
    muestra(santaIsabel?"collao":regional?"hualpen":"web",categoria,items);
    console.log(nombreLocal, "| Con precio:", items.filter(item => item.offers?.price).length);
    return;
  }
  await guardarDespensa(uri!, cadena, contexto, items, tarjetas, categoria);
}

importar().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message.replace(/mongodb(?:\+srv)?:\/\/\S+/gi, "[conexión privada]") : "Falló la importación.");
  process.exitCode = 1;
});
