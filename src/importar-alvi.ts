import {Paginacion} from "./paginacion.js";
import {AccesoPendiente,revisarPagina} from "./acceso.js";
import {chromium} from "playwright";
import {muestra} from "./categorias.js";
import {leerAlvi,validarPaginaAlvi} from "./alvi.js";
import {rutasAlvi,seccion} from "./rutas-web.js";
import {guardarDespensa} from "./guardar-despensa.js";

async function importar(){
  const [categoria,ruta]=seccion(rutasAlvi,process.argv);
  const guardar=process.argv.includes("--guardar");
  const uri=process.env.MONGODB_URI;
  if(guardar&&(!uri||process.argv.includes("--prueba")||process.argv.includes("--muestra")))throw Error("Configuración de escritura incompatible");
  const navegador=await chromium.launch({channel:"chrome"});
  try{
    const p=await navegador.newPage({locale:"es-CL",timezoneId:"America/Santiago"});
    const unicos=new Map<string,ReturnType<typeof leerAlvi>["items"][number]>();
    const control=new Paginacion(50,5000);
    let anunciados=0,paginas=1;
    for(let n=1;n<=paginas;n++){
      const fuente="https://www.alvi.cl/category/"+ruta+(n===1?"":"?page="+n);
      const respuesta=await p.goto(fuente,{waitUntil:"domcontentloaded",timeout:45000});
      await revisarPagina(p,respuesta);
      if(!respuesta?.ok()||p.url()!==fuente)throw Error("Página inesperada "+n);
      const contador=await p.getByText(/^\([\d.]+ resultados\)$/i).first().innerText({timeout:15000});
      const total=Number(contador.replace(/\D/g,""));
      const paso=control.actualizar(total,n);
      anunciados=control.maximo;
      if(guardar||process.argv.includes("--todas"))paginas=paso.paginas;
      const esperadas=paso.esperadas;
      if(!esperadas)break;
      const antes=unicos.size;
      const links=p.locator('a[href^="/product/"][title]');
      await links.first().waitFor();
      for(let i=0;i<35&&await links.count()<esperadas;i++){
        await p.mouse.wheel(0,580);
        await p.waitForTimeout(200);
      }
      await p.waitForTimeout(700);
      let lectura=leerAlvi(await p.content(),n,fuente);
      // Alvi puede reemplazar el listado mientras carga. Releer antes de aceptar una diferencia.
      if(lectura.total!==esperadas){
        await p.waitForTimeout(1800);
        lectura=leerAlvi(await p.content(),n,fuente);
      }
      const {items,total:tarjetas}=lectura;
      console.log(ruta,n,"de",paginas,items.filter(i=>i.offers.price).length,"precios regulares de",tarjetas,"tarjetas",items.filter(i=>i.mayorista?.tramos.some(t=>t.desde>1)).length,"con volumen",items.filter(i=>i.mayorista?.medida).length,"con medida");
      validarPaginaAlvi(esperadas,tarjetas,items.length);
      for(const item of items){
        const previo=unicos.get(item.url);
        if(previo&&previo.offers.price!==item.offers.price)throw Error("Precios incompatibles");
        unicos.set(item.url,item);
      }
      if(unicos.size===antes)throw Error("Página repetida "+n);
    }
    if(![...unicos.values()].some(i=>i.offers.price))throw Error("Sin precios verificables");
    if(guardar||process.argv.includes("--todas"))control.comprobar(unicos.size);
    else if(unicos.size<Math.min(anunciados,paginas*50)*0.95)throw Error("Cobertura Alvi menor al 95% en "+ruta);
    muestra("alvi-web",categoria,[...unicos.values()]);
    if(guardar)await guardarDespensa(uri!,"alvi",{alcance:"web",sucursalId:null},[...unicos.values()],anunciados,categoria);
  }finally{await navegador.close()}
}
importar().catch(e=>{console.error(e instanceof Error?e.message.replace(/mongodb(\+srv)?:\/\/\S+/gi,"[privado]"):"Error");process.exitCode=e instanceof AccesoPendiente?42:1});
