import type {Page,Response} from "playwright";

export class AccesoPendiente extends Error {}
export function revisarAcceso(estado:number,titulo:string){
  if([401,403,429].includes(estado)||/robot or human|verificaci[oó]n de seguridad|verifica que eres humano|just a moment|captcha|un momento…/i.test(titulo)){
    throw new AccesoPendiente("Acceso restringido o verificación requerida (HTTP "+estado+"). Se conserva el historial de la categoría.");
  }
}
export async function revisarPagina(p:Page,r:Response|null){
  revisarAcceso(r?.status()??0,await p.title());
}
