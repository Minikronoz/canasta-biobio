// No alterar la identidad de los productos al normalizar términos de búsqueda.
export function normalizar(s:string){
  return s.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g,"")
    .replace(/(\d+(?:[.,]\d+)?)\s*(kilogramos?|kilos?|kgs?|gramos?|grs?|g|mililitros?|ml|cc|cl|litros?|lts?|l)\b/g,
      (_,n,u)=>{
        const factor=/^[kl]/.test(u)?1000:u==="cl"?10:1;
        return " "+Math.round(Number(n.replace(",","."))*factor)+(/^[kg]/.test(u)?"g":"ml")+" ";
      })
    .replace(/[^a-z0-9]+/g," ").trim();
}

type Entrada={busqueda:string};
const indices=new WeakMap<Entrada[],Map<string,number>>();
function vocabulario(grupos:Entrada[]){
  const indice=new Map<string,number>();
  for(const g of grupos)for(const palabra of new Set(g.busqueda.split(" "))){
    indice.set(palabra,(indice.get(palabra)??0)+1);
  }
  indices.set(grupos,indice);
  return indice;
}

// Edición simple, incluyendo dos letras intercambiadas.
function cerca(a:string,b:string){
  if(Math.abs(a.length-b.length)>1)return false;
  let i=0;
  while(i<a.length && a[i]===b[i])i++;
  if(a.length!==b.length)return a.length>b.length?a.slice(i+1)===b.slice(i):a.slice(i)===b.slice(i+1);
  return a.slice(i+1)===b.slice(i+1) ||
    (a[i]===b[i+1] && b[i]===a[i+1] && a.slice(i+2)===b.slice(i+2));
}

export function prepararBusqueda(grupos:Entrada[],valor:string){
  const original=normalizar(valor);
  if(!original)return {terminos:[],correccion:""};
  const indice=indices.get(grupos)??vocabulario(grupos);
  const terminos=original.split(" ").map(t=>{
    if(indice.has(t)||!/^[a-z]{4,24}$/.test(t))return t;
    let mejor=t, frecuencia=1;
    for(const [p,n] of indice){
      if(p.startsWith(t))return t;
      if(n>frecuencia && p[0]===t[0] && cerca(t,p)){mejor=p;frecuencia=n}
    }
    return mejor;
  });
  const corregida=terminos.join(" ");
  return {terminos,correccion:corregida===original?"":corregida};
}

export function relevancia(valor:string,terminos:string[]){
  if(!terminos.length)return 0;
  const partes=valor.split(" ");
  let puntos=0;
  for(const t of terminos){
    if(partes.includes(t))puntos+=3;
    else if(/^\d+$/.test(t)&&partes.some(p=>p===t+"ml"||p===t+"g"))puntos+=2;
    else if(/^\d/.test(t) || !partes.some(p=>p.startsWith(t)))return -1;
  }
  if(partes[0]===terminos[0])puntos+=6;
  if(valor.startsWith(terminos.join(" ")))puntos+=3;
  return puntos;
}
