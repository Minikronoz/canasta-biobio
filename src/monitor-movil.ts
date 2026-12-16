import express from "express";
import {rateLimit} from "express-rate-limit";
import {esClave,nuevaClave,desbloquear,sitioMonitor,type Configuracion} from "./monitor-claves.js";
import {fileURLToPath} from "node:url";

const temporal="__Host-cb-sesion",equipo="__Host-cb-equipo";
const privada={httpOnly:true,secure:true,sameSite:"strict" as const,path:"/"};
const raiz=fileURLToPath(new URL("../acceso/",import.meta.url));
function cookie(req:express.Request,nombre:string){
  const valor=req.headers.cookie?.split(/;\s*/).find(v=>v.startsWith(nombre+"="))?.slice(nombre.length+1);
  return esClave(valor)?valor:"";
}

export function monitorMovil(leer:()=>Promise<Configuracion|null>,panel:express.Router,ahora=Date.now){
  const r=express.Router();
  let version="",sesion="",fin=0,contador=-1,fallos=0,limite=0,usado=false;
  async function configuracion(){
    const c=await leer();
    if(version!==c?.version){
      version=c?.version??"";
      sesion="";fin=0;contador=-1;fallos=0;limite=0;usado=false;
    }
    return c;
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
      const {codigo,enlace=""}=req.body??{};
      if(typeof codigo!=="string"||!/^\d{6}$/.test(codigo)||typeof enlace!=="string")return res.sendStatus(400);
      try{
        const c=await configuracion(),t=ahora();
        if(!c||(enlace&&usado))return res.sendStatus(401);
        const acceso=desbloquear(c,cookie(req,equipo),enlace,t);
        if(!acceso)return res.sendStatus(401);
        if(t>=limite){fallos=0;limite=t+300000}
        if(fallos>=5)return res.sendStatus(429);
        const delta=acceso.totp.validate({token:codigo,timestamp:t,window:1,afterCounter:contador});
        if(delta===null){fallos++;return res.sendStatus(401)}
        contador=acceso.totp.counter({timestamp:t})+delta;
        fallos=0;
        if(enlace)usado=true;
        sesion=nuevaClave();
        fin=t+900000;
        res.cookie(equipo,acceso.dispositivo,{...privada,maxAge:90*86400000});
        res.cookie(temporal,sesion,{...privada,maxAge:900000});
        return res.sendStatus(204);
      }catch{return res.sendStatus(503)}
    });
  r.post("/salir",(req,res)=>{
    if(cookie(req,temporal)===sesion)sesion="";
    res.clearCookie(temporal,privada).sendStatus(204);
  });
  r.use(async(req,res,next)=>{
    const valida=()=>sesion!==""&&cookie(req,temporal)===sesion&&fin>ahora()&&!!cookie(req,equipo);
    const denegar=()=>req.path==="/"||req.path==="/index.html"?res.redirect(303,"/monitor/entrar"):res.sendStatus(401);
    if(!valida())return denegar();
    try{
      const c=await configuracion();
      if(!c||!valida()||!desbloquear(c,cookie(req,equipo),"",ahora()))return denegar();
      res.set("X-Monitor-Vence",String(fin));
      next();
    }catch{res.sendStatus(503)}
  });
  r.use(panel);
  return r;
}
