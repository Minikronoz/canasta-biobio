import {normalizar} from "./busqueda.js";
import {claveMarca,patronMarca} from "./marcas.js";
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

// Solo para gaseosas individuales. No inferir que una botella genérica de
// otro tamaño es desechable ni confundir recargas con envase incluido.
type Identidad=Pick<Oferta,"nombre"|"marca"|"categoria"|"bebida"|"url">;
function claveGaseosa(p:Identidad,marca:string,nombre:string,formato:string){
  const ficha=p.bebida;
  if(p.categoria!=="refrescos"||ficha?.tipo!=="bebida"||ficha.unidades!==1||!ficha.ml||
     /\b(pack|combo|vidrio|lata|envase|incluye|recarga|surtid[oa])\b/.test(nombre))return;
  const base=({cocacola:"coca cola",canadadry:"canada dry",limonsoda:"limon soda"} as Record<string,string>)[marca]??marca;
  if(!/^(coca cola|pepsi|fanta|sprite|bilz|pap|kem|crush|7up|canada dry|schweppes|limon soda)$/.test(base))return;
  const n=nombre.replace(patronMarca(marca).todos,base);
  const url=normalizar(p.url);
  const retorno=(n+" "+url).replace(/\bno retornable\b/g,"desechable");
  if(/\b(retornable|returnable|retorn|ret|vidrio|envase|pack|recarga)\b/.test(retorno))return;
  if(ficha.ml!==3000&&!/\b(desechable|no retor)\b/.test(retorno))return;
  const contenido=(" "+n+" ").replace(" "+base+" "," ").replace(/\b(?:bebida|gaseosa|botella|no retornable|desechable)\b/g," ")
    .replace(/\b(?:sin azucar(?:es)?|cero azucar(?:es)?|zero azucar(?:es)?)\b(?!\s+(?:anadid|agregad))/g,"zero")
    .replace(new RegExp("\\b"+ficha.ml+"ml\\b")," ").trim().replace(/\s+/g," ");
  // Mantener sabores, cafeína, Light y Zero separados, incluso con la misma marca.
  if(base==="coca cola"&&!/^(original|zero|light)$/.test(contenido))return;
  return {id:["gaseosa",base,formato,contenido].join("|"),nombre:p.nombre};
}


// Conservar el pasillo original de cada oferta. Solo se comparte la clave
// de comparación entre secciones que venden las mismas presentaciones.
export function familia(categoria:string){
  if(["despensa","snacks","panaderia"].includes(categoria))return "secos";
  if(["lacteos","refrigerados","postres","huevos"].includes(categoria))return "frio";
  return categoria;
}

// Normalizar únicamente denominaciones equivalentes sin eliminar la variante.
function normalizarVariante(tipo:string){
  let t=tipo;
  if(/\b(?:leche|yogur)\b/.test(t)){
    t=t.replace(/\bsemi descremad([oa])\b/g,"semidescremad$1")
      .replace(/\blibre de lactosa\b/g,"sin lactosa")
      .replace(/\bdeslactosad[oa]\b/g,"sin lactosa");
  }
  if(/\barroz\b/.test(t)){
    t=t.replace(/\bgrado\s*([12])\b/g,"grado $1");
  }
  return t;
}

function variantes(tipo:string){
  const atributos=tipo.match(/\b(?:sin lactosa|sin azucar(?:es)?(?: anadid[oa]s?| agregad[oa]s?)?|sin cafeina|sin gluten|sin alcohol|sin gas|con gas|grado [12]|semidescremad[oa]|descremad[oa]|enter[oa]|integral|original|zero|light|vainilla|chocolate|frutilla|frambuesa|natural)\b/g)??[];
  return atributos.sort().join(",");
}

function equivalencias(tipo:string,categoria:string){
  let t=tipo.replace(/\bgalletas?\b/g,"galleta").replace(/\bfideos?\b/g,"fideo")
    .replace(/\b(?:unidad(?:es)?|unds?|uds?)\b/g,"un").replace(/\bdoy pack\b/g,"doypack")
    .replace(/\bshampu\b/g,"shampoo").replace(/\bsin azucares\b/g,"sin azucar");
  // No quitar el sabor en "sin sabor", ni equivaler fruta real y saborizante.
  if(/\b(yogur|helado|gelatina|galleta|jalea|gomitas|caramelo|postre|papas fritas|leche saborizada)\b/.test(t)
    && !/\b(sin|con|no|natural|trozos)\b/.test(t))t=t.replace(/\bsabor (?=[a-z])/, "");
  if(categoria==="quesos" && /\bqueso\b/.test(t))t=t.replace(/\benvasado\b/,"");
  if(categoria==="botilleria" && /\b(vino|gin|whisky|whiskey|ron|pisco|vodka|espumante|tequila)\b/.test(t))
    t=t.replace(/\bbotella\b/,"");
  if(categoria==="limpieza" && /\b(lavalozas|detergente liquido|cloro|limpiador|suavizante)\b/.test(t))
    t=t.replace(/\bbotella\b/,"");
  if(/\b(yogur|postre|flan|helado)\b/.test(t))t=t.replace(/\bpote\b/,"");
  if(/\b(galleta|papas fritas|ramitas|fideo|harina|frutos secos|avena|pan molde|arvejas|choclo|pistachos|mani|alimento seco)\b/.test(t))
    t=t.replace(/\bbolsa\b/,"");
  return t.trim().replace(/\s+/g," ");
}

export function claveProducto(p:Identidad,formato:string,verificado?:string,ampliar=false){
  const marca=claveMarca(p.marca);
  if(!marca||/^(?:otros?|varios|generico|sinmarca|noaplica|sm)$/.test(marca))return;
  if(verificado)return {id:"ficha:"+verificado,nombre:verificado};
  if(!formato||/[+%]|\d[.,]\d+\s*(?:gr?s?|ml|cc)\b/i.test(p.nombre))return;
  if(!p.bebida && (/[×]|\d\s*x\s*\d|\b(packs?|combo|unidades|granel|aprox|surtido)\b/i.test(p.nombre)))return;
  if(p.bebida && (!p.bebida.unidades||!p.bebida.ml))return;
  const nombre=normalizar(sinMedidaRepetida(p.nombre));
  const gaseosa=claveGaseosa(p,marca,nombre,formato);
  if(gaseosa)return gaseosa;
  const patron=patronMarca(p.marca!);
  let tipo=nombre.replace(patron.dentro," ").trim().replace(/\s+/g," ");
  tipo=tipo.replace(patron.final,"");
  tipo=tipo.replace(/\byogh?urt?\b/g,"yogur").replace(/\bg([12])\b/g,"grado $1")
    .replace(/\bdetergente en polvo\b/,"detergente polvo");
  tipo=normalizarVariante(tipo);
  if(ampliar)tipo=equivalencias(tipo,p.categoria);
  const variante=variantes(tipo);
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
  const id=[marca,formato,variante,restricciones.sort().join(","),palabras.sort().join(" ")].join("|");
  return {id,nombre:patron.dentro.test(nombre)?p.nombre:p.nombre+" · "+p.marca};
}
