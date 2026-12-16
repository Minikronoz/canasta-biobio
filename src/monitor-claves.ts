import {createCipheriv,createDecipheriv,randomBytes} from "node:crypto";
import {Secret,TOTP} from "otpauth";

export const sitioMonitor="https://canasta-biobio.onrender.com";
export const nuevaClave=()=>randomBytes(32).toString("base64url");
export const esClave=(s:unknown):s is string=>typeof s==="string"&&/^[A-Za-z0-9_-]{43}$/.test(s);
type Sobre={iv:string;datos:string;tag:string};
export type Configuracion={_id:string;version:string;vence:number;dispositivo:Sobre;semilla:Sobre};

function cifrar(clave:string,texto:string):Sobre{
  const iv=randomBytes(12);
  const c=createCipheriv("aes-256-gcm",Buffer.from(clave,"base64url"),iv);
  const datos=Buffer.concat([c.update(texto,"utf8"),c.final()]);
  return {iv:iv.toString("base64url"),datos:datos.toString("base64url"),tag:c.getAuthTag().toString("base64url")};
}
function abrir(clave:string,s:Sobre){
  const c=createDecipheriv("aes-256-gcm",Buffer.from(clave,"base64url"),Buffer.from(s.iv,"base64url"));
  c.setAuthTag(Buffer.from(s.tag,"base64url"));
  return Buffer.concat([c.update(Buffer.from(s.datos,"base64url")),c.final()]).toString("utf8");
}
function reloj(secret:Secret){
  return new TOTP({issuer:"Canasta Biobío",label:"Monitor privado",secret,digits:6,period:30,algorithm:"SHA1"});
}
export function crearAcceso(ahora=Date.now()){
  const enlace=nuevaClave(),dispositivo=nuevaClave(),secret=new Secret({size:20});
  const config:Configuracion={_id:"propietario",version:nuevaClave(),vence:ahora+900000,
    dispositivo:cifrar(enlace,dispositivo),semilla:cifrar(dispositivo,secret.base32)};
  return {config,enlace,uri:reloj(secret).toString()};
}
export function desbloquear(config:Configuracion,dispositivo:string,enlace:string,ahora:number){
  try{
    if(enlace){
      if(ahora>=config.vence||!esClave(enlace))return;
      dispositivo=abrir(enlace,config.dispositivo);
    }
    if(!esClave(dispositivo))return;
    return {dispositivo,totp:reloj(Secret.fromBase32(abrir(dispositivo,config.semilla)))};
  }catch{return}
}
