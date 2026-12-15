import {normalizar} from "./busqueda.js";
import type {Oferta} from "./catalogo.js";

// Solo omitir el envase habitual en familias específicas. Un envase alternativo
// explícito (retornable, recarga, vidrio, etc.) sigue siendo parte de la clave.
const envases:[RegExp,string][]=[
  [/^(?:aceite|vinagre|salsa de soya|jarabe de granadina|cloro gel|agua mineral)\b/,"botella"],
  [/^(?:lentejas|porotos|garbanzos|sal de mar|azucar|detergente en polvo|detergente polvo|arroz)\b/,"bolsa"],
  [/^salsa de tomate\b/,"doypack"],
  [/^(?:sopa|crema de esparragos)\b/,"sobre"],
  [/^bebida energetica\b/,"lata"]
];

// Algunas fichas de aCuenta repiten la misma medida seguida. Nunca sumar
// ni deducir unidades de un pack, ni confundir peso neto con drenado.
export function sinMedidaRepetida(nombre:string){
  if(/[+×]|\d\s*x|x\s*\d|\b(?:packs?|unidades|neto|drenado|combo)\b/i.test(nombre))return nombre;
  return nombre.replace(/\b(\d+(?:[.,]\d+)?\s*(?:kg|g|ml|l))\s+\1\b/i,"$1");
}

export function claveProducto(p:Oferta,formato:string,verificado?:string){
  const marca=normalizar(p.marca??"");
  if(!marca||/^(?:otros?|varios|generico|sin marca|no aplica|s m)$/.test(marca))return;
  if(verificado)return {id:"ficha:"+verificado,nombre:verificado};
  if(!formato||/[+%]|\d[.,]\d+\s*(?:gr?s?|ml|cc)\b/i.test(p.nombre))return;
  if(!p.bebida && (/[×]|\d\s*x\s*\d|\b(packs?|combo|unidades|granel|aprox|surtido)\b/i.test(p.nombre)))return;
  if(p.bebida && (!p.bebida.unidades||!p.bebida.ml))return;
  const nombre=normalizar(sinMedidaRepetida(p.nombre));
  let tipo=(" "+nombre+" ").replace(" "+marca+" "," ").trim();
  if(tipo.endsWith(" "+marca))tipo=tipo.slice(0,-marca.length).trim();
  tipo=tipo.replace(/\byogh?urt?\b/g,"yogur").replace(/\bg([12])\b/g,"grado $1")
    .replace(/\bdetergente en polvo\b/,"detergente polvo");
  // Equivalencias acotadas a presentaciones revisadas en las cinco cadenas.
  if(marca==="maggi" && /^sopa\b/.test(tipo) && ["g:14","g:68","g:76"].includes(formato)){
    tipo=tipo.replace(/\b5 porciones\b/,"").replace(/\bsabor\b/,"");
  }
  const recarga=marca==="clorinda" && formato==="ml:650" && /^cloro gel\b/.test(tipo);
  if(recarga){
    tipo=tipo.replace(/\bdoypack\b/,"");
  }
  if(marca==="heinz" && formato==="g:900" && /^ketchup\b/.test(tipo)){
    tipo=tipo.replace(/\bregular\b/,"");
  }
  const envase=recarga?undefined:envases.find(([re])=>re.test(tipo))?.[1];
  const palabras=tipo.split(" ").filter(t=>t && t!==envase && !["de","del","la","el"].includes(t));
  if(!palabras.some(t=>/^[a-z]{3}/.test(t)))return;
  // Ordenar palabras no debe intercambiar "sin azúcar con gas" y "sin gas con azúcar".
  const restricciones=tipo.match(/\b(?:sin|con|no)\s+\w+/g)??[];
  const id=[marca,formato,restricciones.sort().join(","),palabras.sort().join(" ")].join("|");
  return {id,nombre:nombre.includes(marca)?p.nombre:p.nombre+" · "+p.marca};
}
