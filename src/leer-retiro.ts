import {AccesoPendiente,revisarPagina} from "./acceso.js";
import { chromium, type Request } from "playwright";

export async function* leerRetiro(fuente: string, nombreLocal: string, destino: number | "ultima" | "todas") {
  const navegador = await chromium.launch({ channel: "chrome" });
  try {
    async function seleccionar(){
      const pagina = await navegador.newPage({ locale: "es-CL", timezoneId:"America/Santiago", permissions: [] });
      pagina.setDefaultTimeout(25000);
      const errores = new Set<string>();
      function registrar(req: Request, causa: string) {
        if (!["fetch","xhr","document"].includes(req.resourceType())) return;
        const host = new URL(req.url()).hostname;
        if (errores.size < 8 && /(^|\.)(santaisabel\.cl|jumbo\.cl|cencosud\.com)$/.test(host))
          errores.add(host + " " + causa);
      }
      pagina.on("requestfailed", req => registrar(req, req.failure()?.errorText.split(" ")[0] ?? "fallo"));
      pagina.on("response", res => {
        if (res.status() >= 400) registrar(res.request(), "HTTP " + res.status());
      });
      try {
        await pagina.addLocatorHandler(pagina.getByRole("button", { name: "Aceptar todas las cookies" }), async boton => {
          await boton.click();
        });
        await revisarPagina(pagina,await pagina.goto(fuente, { waitUntil: "load", timeout: 45000 }));
        await pagina.locator("[data-cnstrc-browse] [data-cnstrc-item-id]").first().waitFor();
        await pagina.getByRole("button", { name: "Seleccionar método de entrega" }).click();
        const retiro = pagina.getByRole("tab", { name: "Retiro", exact: true });
        const collao = nombreLocal === "Santa Isabel Collao";
        const nombre = collao ? /^(?:Santa\s+Isabel\s+)?Collao$/i : nombreLocal;
        const direccion = /^(?:Av(?:enida)?\.?\s+)?(?:General|Gral\.?)\s+Novoa\s+530\b.*Concepci[oó]n/i;
        const candidatas = pagina.locator("li").filter({visible:true, has: pagina.getByText(nombre, {exact:true})});
        const opcion = collao
          ? candidatas.filter({has: pagina.getByText(direccion)})
          : pagina.getByText(nombreLocal, {exact:true}).filter({visible:true});
        const confirmar = pagina.getByRole("button",{name:"Confirmar local",exact:true});
        const falloListado = pagina.getByText("Los locales de retiro no se cargaron", {exact:true});
        const despacho = pagina.getByRole("tab",{name:"Despacho",exact:true});
        for (let paso=0; paso<3; paso++) {
          if (paso > 0) {
            await despacho.click();
            await pagina.getByRole("button",{name:"Agregar dirección",exact:true})
              .waitFor({timeout:3000}).catch(() => {});
          }
          await retiro.click();
          try {
            await confirmar.waitFor({timeout:5000});
            await opcion.or(falloListado).first().waitFor({timeout:10000 + paso*5000});
            if (await falloListado.isVisible()) throw new Error("El sitio no pudo cargar los locales de retiro de " + nombreLocal);
            await opcion.click();
            await confirmar.click({timeout:5000});
            break;
          } catch (error) {
            console.warn("Selección de retiro", nombreLocal, paso+1, {
              panelRetiro: await confirmar.isVisible(),
              nombres: await candidatas.count(), coincidencias: await opcion.count(),
              errores: [...errores]
            });
            if (paso === 2 || await falloListado.isVisible()) throw error;
          }
        }
        const local = pagina.locator("header").getByText(nombreLocal, { exact: true }).filter({ visible: true });
        await local.waitFor();
        await pagina.reload({waitUntil:"domcontentloaded"});
        await local.waitFor();
        await pagina.locator("[data-cnstrc-browse] [data-cnstrc-item-id]").first().waitFor();
        return {pagina,local};
      } catch(error) {
        console.warn("Falló la selección de", nombreLocal, [...errores]);
        if (process.env["GITHUB_ACTIONS"] === "true") {
          await pagina.screenshot({
            path: "diagnostico-retiro/" + (nombreLocal.includes("Collao") ? "collao" : "hualpen") + "-" + Date.now() + ".png",
            mask: [pagina.locator("input, textarea")], timeout: 5000
          }).catch(() => console.warn("No se pudo capturar el panel"));
        }
        await pagina.close();
        throw error;
      }
    }
    async function abrirRetiro(){
      for(let intento=1;;intento++){
        try{return await seleccionar()}
        catch(error){
          if(error instanceof AccesoPendiente)throw error;
          if(intento>=3){
            if(error instanceof Error && error.message.includes("no pudo cargar los locales"))throw new AccesoPendiente(error.message);
            throw error;
          }
          await new Promise(resolve => setTimeout(resolve, intento * 5000));
          console.warn("Reintentando selección de",nombreLocal);
        }
      }
    }
    const {pagina,local}=await abrirRetiro();
    const enlaces = await pagina.locator('a[aria-label^="Página "][href]').evaluateAll(nodos =>
      nodos.map(n => (n as HTMLAnchorElement).href));
    const paginas = new Map<number, string>([[1, fuente]]);
    for (const enlace of enlaces) {
      const url = new URL(enlace);
      const numero = Number(url.searchParams.get("page"));
      if (url.origin + url.pathname === fuente && Number.isSafeInteger(numero) && numero > 0) {
        paginas.set(numero, enlace);
      }
    }
    const ultima = Math.max(...paginas.keys());
    if ((destino === "ultima" || destino === "todas") && paginas.size === 1) throw new Error("No se pudo verificar la paginación.");
    const numeros = destino === "todas" ? Array.from({ length: ultima }, (_, i) => i + 1)
      : [destino === "ultima" ? ultima : destino];
    for (const numero of numeros) {
      const url = paginas.get(numero);
      if (!url) throw new Error("Página ausente de la paginación regional: " + numero);
      if (numero !== 1) {
        for(let intento=0;;intento++){
          const respuesta=await pagina.goto(url,{waitUntil:"domcontentloaded"});
          await revisarPagina(pagina,respuesta);
          if(respuesta?.ok())break;
          const estado=respuesta?.status()??0;
          if(intento>=2||![500,502,503,504].includes(estado))throw Error("Página "+numero+" · HTTP "+estado);
          console.warn("Página",numero,"· HTTP",estado,"· reintento",intento+1);
          await pagina.waitForTimeout(5000*(intento+1));
        }
        await local.waitFor();
      }
      await pagina.locator(`[data-cnstrc-result-page="${numero}"] [data-cnstrc-item-id]`).first().waitFor();
      await local.waitFor();
      yield { html: await pagina.content(), numero, url };
    }
  } finally {
    await navegador.close();
  }
}
