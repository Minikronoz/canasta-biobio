import {AccesoPendiente,revisarPagina} from "./acceso.js";
import {categoriaDe, ruta, muestra} from "./categorias.js";
import { load } from "cheerio/slim";
import { chromium } from "playwright";
import process from "node:process";
import { guardarDespensa } from "./guardar-despensa.js";


const categoria=categoriaDe(process.argv);
const fuente = "https://www.unimarc.cl/category/"+ruta("unimarc",categoria);

const selector = 'section[id^="shelf__vertical--"]';

function leerTarjetas(html: string, pagina: number, urlPagina: string, esperadas: number) {
  const $ = load(html);
  const observadoEn = new Date();
  const items = $(selector).toArray().map(nodo => {
    const tarjeta = $(nodo);
    const enlace = tarjeta.find('#shelf__title a[href^="/product/"]').first();
    const ruta = enlace.attr("href");
    const name = enlace.attr("title")?.trim();
    if (!ruta || !name) throw new Error("Tarjeta sin enlace o nombre.");
    const marca = enlace.find('[class*="Shelf_brandText"]').text().trim();
    // El precio de lista corresponde a una unidad sin condiciones de club o pack.
    const etiqueta = tarjeta.find('[id^="listPrice__offerPrice--listprice"]').first().text().trim();
    const monto = etiqueta.match(/^\$\s*(\d+(?:\.\d{3})*)\s*(?:c\/u)?$/i);
    const sinStock = /pronto disponible|muy pronto|agotado|sin stock|ver similares/i.test(tarjeta.text());
    const price = !sinStock && monto ? Number(monto[1]!.replaceAll(".", "")) : null;
    const agregar = tarjeta.find('[aria-label="Agregar al carrito"]').length > 0;
    if (!sinStock && agregar && !price) throw new Error("Precio de lista sin verificar para " + name + ": " + etiqueta);
    return {
      name, url: new URL(ruta, fuente).href, brand: marca ? { name: marca } : null,
      image: tarjeta.find("picture img").first().attr("src") ?? null,
      offers: { price, availability: sinStock ? "OutOfStock" : agregar ? "InStock" : null },
      precioLitroPublicado: null, pagina, fuente: urlPagina, observadoEn,
    };
  });
  if (items.length !== esperadas || new Set(items.map(i => i.url)).size !== items.length)
    throw new Error("Página " + pagina + ": se esperaban " + esperadas + " fichas distintas. Se encontraron " + items.length + " tarjetas.");
  return items;
}

async function iniciar() {
  const prueba = process.argv.includes("--prueba") || process.argv.includes("--muestra");
  const uri = process.env["MONGODB_URI"];
  if (!prueba && !uri) throw new Error("Falta MONGODB_URI en .env.");
  const navegador = await chromium.launch({ channel: "chrome", headless: true });
  try {
    const pagina = await navegador.newPage({ locale: "es-CL" });
    const unicos = new Map<string, ReturnType<typeof leerTarjetas>[number]>();
    let total = 0, paginas = 1, tarjetas = 0;
    for (let numero = 1; numero <= paginas; numero++) {
      const url = numero === 1 ? fuente : fuente + "?page=" + numero;
      const respuesta = await pagina.goto(url, { waitUntil: "commit", timeout: 45000 });
      await revisarPagina(pagina,respuesta);
      if (new URL(pagina.url()).pathname!==new URL(fuente).pathname || (numero>1 && new URL(pagina.url()).searchParams.get('page')!==String(numero))) throw new Error("Unimarc redirigió a otro pasillo");
      if (!respuesta?.ok()) throw new Error("Unimarc respondió HTTP " + respuesta?.status());
      await pagina.locator(selector).first().waitFor({timeout: 30000});
      if (numero === 1) {
        const contador = await pagina.getByText(/^\([\d.]+ resultados\)$/i).first().innerText();
        total = Number(contador.replace(/\D/g, ""));
        if (!total) throw new Error("No se pudo identificar el total de la categoría.");
        paginas = prueba && !process.argv.includes("--todas") ? 1 : Math.ceil(total / 50);
      }
      await pagina.waitForLoadState("load", {timeout: 45000});
      let esperadas = Math.min(50, total - (numero - 1) * 50);
      // El HTML inicial puede mostrar precios antes de que se actualicen las tarjetas.
      const listado = pagina.locator(selector);
      let anterior = "", estableDesde = Date.now();
      const inicio = Date.now();
      while (true) {
        const textos = await listado.allInnerTexts();
        const actual = JSON.stringify(textos);
        if (actual !== anterior) estableDesde = Date.now();
        const estable = Date.now() - estableDesde;
        if (textos.length === esperadas && estable >= 2000) break;
        // Unimarc a veces publica 49 enlaces distintos en una página de 50.
        if (esperadas === 50 && textos.length === 49 && Date.now() - inicio >= 30000 && estable >= 2000) {
          console.warn("Falta una ficha en página", numero);
          esperadas = textos.length;
          break;
        }
        if (Date.now() - inicio >= 35000) throw new Error("El listado no se estabilizó en página " + numero);
        anterior = actual;
        await pagina.waitForTimeout(400);
      }
      const items = leerTarjetas(await pagina.content(), numero, url, esperadas);
      const antes = unicos.size;
      for (const item of items) {
        const previo=unicos.get(item.url);
        if(previo && (previo.offers.price!==item.offers.price || previo.offers.availability!==item.offers.availability))
          throw Error("Precio o disponibilidad contradictorios en página "+numero);
        unicos.set(item.url, item);
      }
      if (unicos.size === antes) throw new Error("Unimarc repitió la página " + numero);
      tarjetas += items.length;
      console.log("Página", numero, "de", paginas, "| Productos distintos:", unicos.size);
    }
    if(paginas===Math.ceil(total/50) && unicos.size<total*0.95)
      throw Error("Cobertura Unimarc inferior al 95%: "+unicos.size+" de "+total);
    if(![...unicos.values()].some(i=>i.offers.price && i.offers.availability==="InStock")) throw Error("Sin precios disponibles en Unimarc");
    if (prueba) {
      muestra("unimarc-web",categoria,[...unicos.values()]);
      const conPrecio = [...unicos.values()].filter(item => item.offers.price).length;
      console.log("Unimarc | Con precio:", conPrecio);
      return;
    }
    await guardarDespensa(uri!, "unimarc", { alcance: "web", sucursalId: null }, [...unicos.values()], tarjetas, categoria);
  } finally {
    await navegador.close();
  }
}

iniciar().catch((error: Error) => {
  console.error(error.message.replace(/mongodb(?:\+srv)?:\/\/\S+/gi, "[conexión privada]"));
  process.exitCode = error instanceof AccesoPendiente ? 42 : 1;
});
