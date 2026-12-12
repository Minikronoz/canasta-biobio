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
        for (let paso=0; paso<3; paso++){
          if (paso===0 || (await retiro.getAttribute("aria-selected")) !== "true") await retiro.click();
          try {
            await opcion.waitFor({ timeout: 8000 });
            break;
          } catch(error){
            if(paso===2){
              const estado=await pagina.evaluate(()=>{
                const lineas=document.body.innerText.split("\n");
                return {
                  locales:lineas.filter(l=>/^(Jumbo|Santa Isabel) .+/.test(l)).length,
                  avisos:lineas.filter(l=>/selecciona tu (región|comuna)|sin resultados|no (pudimos|encontramos|hay locales)|intenta nuevamente|verifica que|cargando locales|elige tu (región|comuna)|ocurrió un error/i.test(l)).slice(-3).map(l=>l.slice(0,90))
                };
              });
              console.warn("Selector de retiro",JSON.stringify(estado),"pestaña activa:",await retiro.getAttribute("aria-selected"));
              throw error;
            }
          }
        }
        await opcion.click();
        await pagina.getByRole("button", { name: "Confirmar local" }).click();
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
