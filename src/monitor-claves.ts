import {createCipheriv,createDecipheriv,randomBytes,pbkdf2} from "node:crypto";
import {Secret,TOTP} from "otpauth";

export const sitioMonitor="https://canasta-biobio.onrender.com";
export const nuevaClave=()=>randomBytes(32).toString("base64url");
export const esClave=(s:unknown):s is string=>typeof s==="string"&&/^[A-Za-z0-9_-]{43}$/.test(s);
type Sobre={iv:string;datos:string;tag:string};
export type Configuracion={_id:string;version:string;sal:string;semilla:Sobre};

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
function derivar(password:string,sal:string){
  return new Promise<string>((resolve,reject)=>{
    pbkdf2(password.normalize("NFC"),Buffer.from(sal,"base64url"),600000,32,"sha256",
      (err,key)=>err?reject(err):resolve(key.toString("base64url")));
  });
}
export function claveValida(password:unknown):password is string{
  return typeof password==="string" && password.length<=128 && [...password.normalize("NFC").trim()].length>=15;
}
export function nuevoAutenticador(){
  return reloj(new Secret({size:20}));
}
export async function crearAcceso(password:string,totp=nuevoAutenticador()){
  if(!claveValida(password))throw Error("Contraseña inválida");
  const sal=nuevaClave();
  const config:Configuracion={_id:"propietario",version:nuevaClave(),sal,
    semilla:cifrar(await derivar(password,sal),totp.secret.base32)};
  return {config,uri:totp.toString()};
}
export async function desbloquear(config:Configuracion,password:string){
  if(!esClave(config.sal)||!claveValida(password))return;
  const clave=await derivar(password,config.sal);
  try{return reloj(Secret.fromBase32(abrir(clave,config.semilla)))}catch{return}
}
