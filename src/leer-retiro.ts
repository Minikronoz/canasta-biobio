import { chromium } from "playwright";

export async function* leerRetiro(fuente: string, nombreLocal: string, destino: number | "ultima" | "todas") {
  const navegador = await chromium.launch({ channel: "chrome" });
  try {
    async function seleccionar(){
      const pagina = await navegador.newPage({ locale: "es-CL", timezoneId:"America/Santiago", permissions: [] });
      pagina.setDefaultTimeout(25000);
      try {
        await pagina.addLocatorHandler(pagina.getByRole("button", { name: "Aceptar todas las cookies" }), async boton => {
          await boton.click();
        });
        await pagina.goto(fuente, { waitUntil: "load", timeout: 45000 });
        await pagina.locator("[data-cnstrc-browse] [data-cnstrc-item-id]").first().waitFor();
        await pagina.getByRole("button", { name: "Seleccionar método de entrega" }).click();
        const retiro = pagina.getByRole("tab", { name: "Retiro", exact: true });
        const opcion = pagina.getByText(nombreLocal, { exact: true }).filter({visible:true});
        // El sitio puede marcar Retiro como activo mientras aún muestra Despacho.
        const confirmar=pagina.getByRole("button",{name:"Confirmar local",exact:true});
        for(let paso=0;paso<3;paso++){
          if(paso>0)await pagina.getByRole("tab",{name:"Despacho",exact:true}).click();
          await retiro.click();
          try{
            await confirmar.waitFor({timeout:5000});
            await opcion.waitFor({timeout:10000});
            break;
          }catch(error){
            if(paso===2)throw error;
          }
        }
        await opcion.click();
        await confirmar.click();
        const local = pagina.locator("header").getByText(nombreLocal, { exact: true }).filter({ visible: true });
        await local.waitFor();
        await pagina.reload({waitUntil:"domcontentloaded"});
        await local.waitFor();
        await pagina.locator("[data-cnstrc-browse] [data-cnstrc-item-id]").first().waitFor();
        return {pagina,local};
      } catch(error) {
        await pagina.close();
        throw error;
      }
    }
    async function abrirRetiro(){
      for(let intento=1;;intento++){
        try{return await seleccionar()}
        catch(error){
          if(intento>=3)throw error;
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
        const respuesta = await pagina.goto(url, { waitUntil: "domcontentloaded" });
        if (!respuesta?.ok()) throw new Error("Falló la descarga de la página " + numero);
        await local.waitFor();
      }
      await pagina.locator(`[data-cnstrc-result-page="${numero}"] [data-cnstrc-item-id]`).first().waitFor();
      yield { html: await pagina.content(), numero, url };
    }
  } finally {
    await navegador.close();
  }
}
