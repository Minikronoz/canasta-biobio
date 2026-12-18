import {appendFileSync} from "node:fs";
const inicio=Date.parse("2026-12-18T03:22:27Z");
const fin=inicio+86400000;
const ahora=Date.now();
const resumen=[];
function resultado(texto,ok=true){
  resumen.push((ok?"✓ ":"✗ ")+texto);
  if(!ok)process.exitCode=1;
}
async function web(){
  for(const ruta of ["/","/api/estado","/api/catalogo?categoria=despensa"]){
    const t=Date.now();
    try{
      const r=await fetch("https://canasta-biobio.onrender.com"+ruta,{signal:AbortSignal.timeout(75000),redirect:"error"});
      const valido=r.ok&&(ruta==="/"? (await r.text()).includes("escaparate.js"):
        ruta==="/api/estado"? (await r.json()).estado==="ok":(await r.json()).filas?.length>0);
      resultado(ruta+" · HTTP "+r.status+" · "+(Date.now()-t)+" ms",valido);
    }catch{resultado(ruta+" · Sin respuesta válida",false)}
  }
}

export async function revisar(pedir){
  const url=new URL("https://api.render.com/v1/logs");
  url.search=new URLSearchParams({
    ownerId:"tea-ctm6k9dds78s73caa68g",resource:"srv-dcedmel9el5s73ad2v9g",
    startTime:new Date(inicio-10000).toISOString(),endTime:new Date(Math.min(ahora,fin)).toISOString(),limit:"100"
  });
  const stats={memoria:0,salidas:0,reinicios:0,renovaciones:0,heap:0,rss:0,ms:0};
  const vistos=new Set();
  for(let i=0;i<50;i++){
    const pagina=await pedir(url);
    if(!Array.isArray(pagina.logs)||typeof pagina.hasMore!=="boolean")throw Error();
    for(const {id,timestamp,message} of pagina.logs){
      if(typeof message!=="string"||!Number.isFinite(Date.parse(timestamp)))throw Error();
      if(id&&vistos.has(id))continue;
      if(id)vistos.add(id);
      const m=message.match(/Catálogo renovado.*?ms:\s*(\d+).*?heapMiB:\s*(\d+).*?rssMiB:\s*(\d+)/);
      if(m){
        stats.renovaciones++;
        stats.ms=Math.max(stats.ms,Number(m[1]));
        stats.heap=Math.max(stats.heap,Number(m[2]));
        stats.rss=Math.max(stats.rss,Number(m[3]));
      }
      if(Date.parse(timestamp)<inicio)continue;
      if(/FATAL ERROR|heap out of memory|out of memory|OOMKilled/i.test(message))stats.memoria++;
      if(/(?:status|code)\s*[:=]?\s*(134|137)\b|Aborted \(core dumped\)/i.test(message))stats.salidas++;
      if(/instance .* restarted/i.test(message))stats.reinicios++;
    }
    if(!pagina.hasMore)return stats;
    if(!pagina.nextStartTime||!pagina.nextEndTime)throw Error();
    url.searchParams.set("startTime",pagina.nextStartTime);
    url.searchParams.set("endTime",pagina.nextEndTime);
  }
  throw Error();
}

if(process.env.GITHUB_ACTIONS==="true" && ahora>=inicio && ahora<fin+6*3600000){
  if(ahora<fin)await web();
  resultado(ahora>=fin?"Informe final de 24 horas":"Resumen acumulado desde el despliegue");
  try{
    const s=await revisar(async url=>{
      if(!process.env.RENDER_MONITOR_24H)throw Error();
      const r=await fetch(url,{headers:{Authorization:"Bearer "+process.env.RENDER_MONITOR_24H},
        redirect:"error",signal:AbortSignal.timeout(15000)});
      if(!r.ok){resultado("API de registros HTTP "+r.status,false);throw Error()}
      return r.json();
    });
    resultado("Renovaciones registradas · "+s.renovaciones,s.renovaciones>0);
    if(s.renovaciones)resultado("Máximos al renovar · heap "+s.heap+" MiB · RSS "+s.rss+" MiB · "+s.ms+" ms");
    resultado("Líneas de error fatal o de memoria · "+s.memoria,!s.memoria);
    resultado("Señales de aborto o salida anormal · "+s.salidas,!s.salidas);
    resultado("Reinicios registrados · "+s.reinicios,!s.reinicios);
  }catch{resultado("No se pudo verificar el historial completo de Render",false)}
  const texto=resumen.join("\n\n")+"\n";
  console.log(texto);
  if(process.env.GITHUB_STEP_SUMMARY)appendFileSync(process.env.GITHUB_STEP_SUMMARY,texto);
}
