import {createHash} from "node:crypto";
import {mkdirSync,readFileSync,readdirSync,writeFileSync} from "node:fs";
import {join} from "node:path";
import {extraer} from "./listado-web.js";
import {diaChile} from "./dia.js";
import {guardarDespensa} from "./guardar-despensa.js";

async function main(){
  const [tienda,dia,confirmacion,...resto]=process.argv.slice(2);
  if((tienda!=="lider"&&tienda!=="tottus")||!dia||!/^\d{4}-\d{2}-\d{2}$/.test(dia)||
    resto.length||(confirmacion!==undefined&&!/^--guardar=[a-f0-9]{16}$/.test(confirmacion)))
    throw Error("Uso: npm run catalogo:local -- lider|tottus AAAA-MM-DD [--guardar=código]");
  const fecha=new Date(dia+"T16:00:00Z");
  if(!Number.isFinite(+fecha)||diaChile(fecha)!==dia||dia>diaChile(new Date()))throw Error("Fecha de captura inválida o futura.");
  const dir=join(".muestras","capturas",tienda,dia);
  mkdirSync(dir,{recursive:true});
  const archivos=readdirSync(dir,{withFileTypes:true}).filter(f=>f.isFile()&&/\.html?$/i.test(f.name))
    .map(f=>f.name).sort((a,b)=>a.localeCompare(b,"es",{numeric:true}));
  if(!archivos.length){
    if(confirmacion)throw Error("Faltan archivos de captura.");
    console.log("Guarda los HTML de Despensa en",dir,"y repite el comando.");
    return;
  }
  const hash=createHash("sha256");
  const lista=new Map<string,ReturnType<typeof extraer>["items"][number]>();
  let tarjetas=0,omitidas=0;
  for(const [i,archivo] of archivos.entries()){
    const html=readFileSync(join(dir,archivo),"utf8");
    if(/<title[^>]*>\s*(Robot or human|Un momento|Just a moment)|Verificación de seguridad en curso/i.test(html))
      throw Error("Página de verificación en "+archivo);
    const {items,total}=extraer(tienda,html,i+1);
    if(!items.length)throw Error("Sin ofertas verificables en "+archivo);
    hash.update(createHash("sha256").update(html).digest());
    tarjetas+=total;omitidas+=total-items.length;
    for(const item of items){
      const previa=lista.get(item.url);
      if(previa&&previa.offers.price!==item.offers.price)throw Error("Precios contradictorios para "+item.name);
      if(!previa)lista.set(item.url,{...item,observadoEn:fecha});
    }
  }
  const datos=[...lista.values()];
  const resumen={tienda,dia,categoria:"despensa",alcance:"web",archivos,tarjetas,omitidas,duplicadas:tarjetas-omitidas-datos.length,unicas:datos.length};
  const codigo=hash.update(JSON.stringify([resumen,datos])).digest("hex").slice(0,16);
  const ruta=join(dir,"revision.json");
  const revision=JSON.stringify({codigo,...resumen,productos:datos.map(p=>({nombre:p.name,marca:p.brand?.name??null,precioCLP:p.offers.price,url:p.url,pagina:p.pagina}))},null,2);
  console.log(resumen);
  if(!confirmacion){
    writeFileSync(ruta,revision);
    console.log("Revisa",ruta,"antes de guardar. Sin cambios en MongoDB.");
    console.log("npm run catalogo:local --",tienda,dia,"--guardar="+codigo);
    return;
  }
  if(confirmacion!=="--guardar="+codigo||readFileSync(ruta,"utf8")!==revision)
    throw Error("El lote o la revisión cambiaron. Genera otra vista previa.");
  const uri=process.env.MONGODB_URI;
  if(!uri)throw Error("Falta MONGODB_URI");
  await guardarDespensa(uri,tienda,{alcance:"web",sucursalId:null},datos,tarjetas);
}
main().catch(e=>{console.error(e instanceof Error?e.message.replace(/mongodb(\+srv)?:\/\/\S+/gi,"[privado]"):"Error");process.exitCode=1});
