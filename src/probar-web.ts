import { chromium } from "playwright";
import { load } from "cheerio/slim";
import { muestra } from "./categorias.js";

const browser = await chromium.launch(process.env["CHROME_PATH"]
  ? { executablePath: process.env["CHROME_PATH"] } : { channel: "chrome" });
try {
  for (const tienda of ["jumbo", "santaisabel"]) {
    const pagina = await browser.newPage({ locale: "es-CL", timezoneId: "America/Santiago", permissions: [] });
    try {
      const origen = "https://www." + tienda + ".cl";
      await pagina.addLocatorHandler(pagina.getByRole("button",{name:"Aceptar todas las cookies"}), b=>b.click());
      await pagina.goto(origen + "/despensa",{waitUntil:"load",timeout:60000});
      const selector = "[data-cnstrc-browse] [data-cnstrc-item-id]";
      await pagina.locator(selector).nth(39).waitFor({state:"attached"});
      const $ = load(await pagina.content());
      const precios = new Map<string,number>();
      for (const tag of $('script[type="application/ld+json"]').toArray()) {
        const lista = JSON.parse($(tag).text());
        if (lista?.["@type"] !== "ItemList") continue;
        for (const {item} of lista.itemListElement) {
          if (item.offers?.priceCurrency === "CLP" && item.offers.availability?.endsWith("/InStock"))
            precios.set(item.url,Number(item.offers.price));
        }
      }
      const vistos = new Set<string>();
      const items = $(selector).toArray().slice(0,40).map(elemento=>{
        const tarjeta = $(elemento);
        const href = tarjeta.find('a[href$="/p"]').first().attr("href");
        const url = new URL(href ?? "", origen);
        const price = Number(tarjeta.attr("data-cnstrc-item-price"));
        const stock = JSON.parse(tarjeta.closest("[data-gtm-impression]").attr("data-gtm-impression") ?? "{}").stock;
        if (!href || url.origin !== origen || vistos.has(url.href) || stock !== true ||
          !Number.isSafeInteger(price) || price <= 0 || precios.get(url.href) !== price)
          throw Error("Tarjeta sin validar: " + url.pathname);
        vistos.add(url.href);
        return {url:url.href, name:tarjeta.attr("data-cnstrc-item-name") || url.pathname,
          offers:{price,availability:"https://schema.org/InStock"},observadoEn:new Date()};
      });
      if (items.length !== 40) throw Error("Muestra incompleta");
      muestra(tienda+"-web","despensa",items);
      console.log(tienda,items.length,"precios web validados sin seleccionar sucursal");
    } catch(e) {
      console.error(tienda, e instanceof Error ? e.message.slice(0,250) : "Error");
      process.exitCode=1;
    } finally { await pagina.close(); }
  }
} finally { await browser.close(); }

