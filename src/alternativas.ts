import {normalizar} from "./busqueda.js";
import {claveMarca,patronMarca} from "./marcas.js";
import type {Oferta} from "./catalogo.js";

type Grupo={ofertas:(Oferta|null)[]};
type Entrada={grupo:Grupo;marca:string};
const indices=new WeakMap<Grupo[],Map<string,Entrada[]>>();

// Conservar variedad, preparación, restricciones y tipo de envase. No inferir
// equivalencias a partir de la categoría y el peso solamente.
export function identidad(p:Oferta){
  const marca=normalizar(p.marca??"");
  if(!marca || /^(?:otros?|generico|sin marca|varios|no aplica)$/.test(marca) ||
    !["despensa","lacteos","quesos","cecinas","congelados","refrescos","limpieza","bebidas"].includes(p.categoria))return;
  if(/[+×%]|\d\s*x\s*\d|\b(?:pack|packs|combo|surtido|oferta|granel|aprox|unidades|uds|un)\b/i.test(p.nombre))return;
  const nombre=(" "+normalizar(p.nombre)+" ").replace(patronMarca(p.marca!).dentro," ").trim().replace(/\s+/g," ");
  const medidas=nombre.match(/\b\d+(?:g|ml)\b/g);
  if(medidas?.length!==1 || !parseInt(medidas[0]!))return;
  // No redondear fracciones de gramos ni interpretar separadores de miles.
  if(/\d[.,]\d{3}|\d[.,]\d+\s*(?:g|gr|ml|cc)\b/i.test(p.nombre))return;
  const tipo=nombre.replace(/\b\d+(?:g|ml)\b/," ").replace(/\s+/g," ").trim();
  if(!/[a-z]{3}/.test(tipo) || /^(?:aceite|arroz|leche|agua|jugo|queso|yogur|yoghurt|bebida|cafe|sal|harina|pasta|azucar|te|pollo|carne|detergente|botella|bolsa|lata)$/.test(tipo))return;
  return {clave:[p.categoria,tipo,medidas[0]].join("|"),marca:claveMarca(p.marca)};
}

function indice(grupos:Grupo[]){
  const previo=indices.get(grupos);
  if(previo)return previo;
  const familias=new Map<string,Entrada[]>(),porId=new Map<string,Entrada[]>();
  const repetidos=new Set<string>(),vistos=new Set<string>();
  for(const grupo of grupos){
    grupo.ofertas.forEach((p,i)=>{
      if(!p)return;
      const clave=i+"|"+normalizar(p.nombre)+"|"+normalizar(p.marca??"");
      if(vistos.has(clave))repetidos.add(clave);
      vistos.add(clave);
    });
  }
  for(const grupo of grupos){
    if(grupo.ofertas.some((p,i)=>p&&repetidos.has(i+"|"+normalizar(p.nombre)+"|"+normalizar(p.marca??""))))continue;
    const producto=grupo.ofertas.find(p=>p&&!p.muestra);
    if(!producto)continue;
    const ficha=identidad(producto);
    if(!ficha)continue;
    const familia=familias.get(ficha.clave)??[];
    familias.set(ficha.clave,familia);
    familia.push({grupo,marca:ficha.marca});
    for(const p of grupo.ofertas)if(p&&!p.muestra){porId.set(p.id,familia);for(const v of p.variantes??[])porId.set(v.id,familia)}
  }
  indices.set(grupos,porId);
  return porId;
}

export function alternativas(grupos:Grupo[],ids:string[],dia:string){
  const porId=indice(grupos);
  return ids.map(id=>{
    const familia=porId.get(id)??[];
    const base=familia.find(e=>e.grupo.ofertas.some(p=>p?.id===id));
    const mejores=new Map<number,Entrada>();
    for(const entrada of familia){
      if(!base || entrada.marca===base.marca)continue;
      entrada.grupo.ofertas.forEach((p,i)=>{
        if(!p || p.muestra || p.observadoEn!==dia || !["publicado","disponible"].includes(p.disponibilidad)
           || !Number.isSafeInteger(p.precio) || !p.precio || p.precio<0)return;
        const anterior=mejores.get(i)?.grupo.ofertas[i];
        if(!anterior || p.precio<anterior.precio!)mejores.set(i,entrada);
      });
    }
    return {id,opciones:[...new Set(mejores.values())].map(e=>e.grupo.ofertas)};
  });
}
