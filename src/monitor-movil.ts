import express from "express";
import {rateLimit,ipKeyGenerator} from "express-rate-limit";
import {claveValida,esClave,nuevaClave,desbloquear,sitioMonitor,type Configuracion} from "./monitor-claves.js";
import {fileURLToPath} from "node:url";

const temporal="__Host-cb-sesion";
const privada={httpOnly:true,secure:true,sameSite:"strict" as const,path:"/"};
const raiz=fileURLToPath(new URL("../acceso/",import.meta.url));
// Los fallos se cuentan por dirección (o bloque IPv6) para que un tercero no
// pueda bloquear al propietario. El tope global solo frena ataques repartidos.
const ventana=300000,porDireccion=5,global=50,maxDirecciones=5000;
function cookie(req:express.Request,nombre:string){
  const valor=req.headers.cookie?.split(/;\s*/).find(v=>v.startsWith(nombre+"="))?.slice(nombre.length+1);
  return esClave(valor)?valor:"";
}

export function monitorMovil(leer:()=>Promise<Configuracion|null>,panel:express.Router,ahora=Date.now){
  const r=express.Router();
  const sesiones=new Map<string,{fin:number;version:string}>();
  const intentos=new Map<string,{fallos:number;fin:number}>();
  let contador=-1,version="",ocupado=false,fallosGlobales=0,finGlobal=0;
  function bloqueado(direccion:string,t:number){
    if(t>=finGlobal){fallosGlobales=0;finGlobal=t+ventana}
    const r=intentos.get(direccion);
    if(r&&t>=r.fin)intentos.delete(direccion);
    return fallosGlobales>=global||(intentos.get(direccion)?.fallos??0)>=porDireccion;
  }
  function fallar(direccion:string,t:number){
    fallosGlobales++;
    if(!intentos.has(direccion)&&intentos.size>=maxDirecciones){
      for(const [k,r] of intentos)if(r.fin<=t)intentos.delete(k);
      // Con la tabla llena de registros vigentes se descarta el más antiguo.
      if(intentos.size>=maxDirecciones)intentos.delete(intentos.keys().next().value!);
    }
    const r=intentos.get(direccion)??{fallos:0,fin:t+ventana};
    r.fallos++;
    intentos.set(direccion,r);
  }
  r.use((req,res,next)=>{
    res.set({"Cache-Control":"private, no-store","X-Robots-Tag":"noindex, nofollow","Referrer-Policy":"no-referrer"});
    if(!req.secure||req.hostname!=="canasta-biobio.onrender.com")return res.sendStatus(403);
    if(req.method==="POST"&&req.get("origin")!==sitioMonitor)return res.sendStatus(403);
    next();
  });
  r.get("/entrar",(_req,res)=>res.sendFile("entrar.html",{root:raiz,cacheControl:false}));
  r.get("/acceso.js",(_req,res)=>res.sendFile("acceso.js",{root:raiz,cacheControl:false}));
  r.get("/acceso.css",(_req,res)=>res.sendFile("acceso.css",{root:raiz,cacheControl:false}));
  r.post("/entrar",rateLimit({windowMs:600000,limit:15,standardHeaders:"draft-7",legacyHeaders:false}),
    express.json({limit:"1kb"}),async(req,res)=>{
      const {codigo,password}=req.body??{};
      if(typeof codigo!=="string"||!/^\d{6}$/.test(codigo)||!claveValida(password))return res.sendStatus(401);
      if(ocupado)return res.sendStatus(429);
      const direccion=ipKeyGenerator(req.ip??"");
      if(bloqueado(direccion,ahora()))return res.sendStatus(429);
      ocupado=true;
      try{
        const c=await leer();
        if(!c||!esClave(c.sal))return res.sendStatus(503);
        if(version!==c.version){sesiones.clear();contador=-1;version=c.version}
        const totp=await desbloquear(c,password);
        const t=ahora();
        const delta=totp?.validate({token:codigo,timestamp:t,window:1,afterCounter:contador});
        if(!totp||delta==null){fallar(direccion,t);return res.sendStatus(401)}
        contador=totp.counter({timestamp:t})+delta;
        intentos.delete(direccion);
        sesiones.delete(cookie(req,temporal));
        for(const [id,s] of sesiones)if(s.fin<=t)sesiones.delete(id);
        const id=nuevaClave();
        sesiones.set(id,{fin:t+900000,version:c.version});
        res.clearCookie("__Host-cb-equipo",privada);
        res.cookie(temporal,id,{...privada,maxAge:900000});
        return res.sendStatus(204);
      }catch{return res.sendStatus(503)}
      finally{ocupado=false}
    });
  r.post("/salir",(req,res)=>{
    sesiones.delete(cookie(req,temporal));
    res.clearCookie(temporal,privada).sendStatus(204);
  });
  r.use(async(req,res,next)=>{
    const id=cookie(req,temporal),s=sesiones.get(id);
    const denegar=()=>{
      sesiones.delete(id);
      return req.path==="/"||req.path==="/index.html"?res.redirect(303,"/monitor/entrar"):res.sendStatus(401);
    };
    if(!s||s.fin<=ahora())return denegar();
    try{
      const c=await leer();
      if(!c||s.version!==c.version||s.fin<=ahora()||!sesiones.has(id))return denegar();
      res.set("X-Monitor-Vence",String(s.fin));
      next();
    }catch{res.sendStatus(503)}
  });
  r.use(panel);
  return r;
}
