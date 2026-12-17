import {randomBytes,timingSafeEqual} from "node:crypto";
import type {RequestHandler} from "express";

export function sesionPrivada(port:number){
  const origin="http://127.0.0.1:"+port;
  const username="monitor";
  const password=randomBytes(32).toString("hex");
  const esperado=Buffer.from("Basic "+Buffer.from(username+":"+password).toString("base64"));
  const proteger:RequestHandler=(req,res,next)=>{
    res.set({"Cache-Control":"no-store","X-Content-Type-Options":"nosniff","Content-Security-Policy":"default-src 'self'; img-src 'self' https:; frame-ancestors 'none'; base-uri 'none'; form-action 'none'","Referrer-Policy":"no-referrer","Cross-Origin-Resource-Policy":"same-origin"});
    const sitio=req.get("Sec-Fetch-Site");
    if(req.headers.host!=="127.0.0.1:"+port || (sitio && !["none","same-origin"].includes(sitio)) ||
        (req.headers.origin && req.headers.origin!==origin)){
      res.sendStatus(403);return;
    }
    const recibido=Buffer.from(req.get("Authorization")??"");
    if(recibido.length!==esperado.length||!timingSafeEqual(recibido,esperado)){
      res.set("WWW-Authenticate",'Basic realm="Monitor local"').sendStatus(401);return;
    }
    next();
  };
  return {origin,proteger,httpCredentials:{origin,username,password}};
}
