// Cada cadena escribe la marca a su manera: "Coca-Cola", "coca cola", "CocaCola".
// Comparar sin mayúsculas, tildes, espacios ni signos. El dato original no se modifica.
const simple=(s?:string|null)=>(s??"").normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase().replace(/[^a-z0-9]/g,"");

// Variantes que una tienda publica como marca y errores de escritura, revisados uno a uno.
// La variante sigue en el nombre del producto. No agregar líneas con identidad propia
// (Nivea Men, Iansa Agro, PF Listo) ni marcas parecidas (Barcel y Barceló).
const equivalentes:Record<string,string>={
  cocacolazero:"cocacola",cocacolalight:"cocacola",cocacolazz:"cocacola",
  pepsizero:"pepsi",spritezero:"sprite",kemzero:"kem",kempina:"kem",limonsodalight:"limonsoda",
  cristalcerveza:"cristal",escudosilver:"escudo",
  niveaformen:"niveamen",niveavisage:"nivea",rexonamen:"rexona",rexonawomen:"rexona",rexonaclinical:"rexona",
  simondsprofessional:"simonds",
  hagendazs:"haagendazs",hawaiantropic:"hawaiiantropic",lasbezanilla:"lasbezanillas",diaguita:"diaguitas",
  thepoweroffoods:"thepoweroffood",freshtopping:"freshtoppins",willkitral:"willikitral",sanito:"saniito",
  globeltalia:"globeitalia",cerealita:"cerealitas",monsters:"monster"
};
// Las marcas se repiten en miles de fichas. El límite evita crecer con textos de búsqueda.
const claves=new Map<string,string>();
export function claveMarca(marca?:string|null){
  if(!marca)return "";
  let clave=claves.get(marca);
  if(clave===undefined){
    clave=simple(marca);
    // Una marca escrita solo con signos u otro alfabeto conserva su texto.
    clave=Object.hasOwn(equivalentes,clave)?equivalentes[clave]!:clave||marca.trim().toLowerCase();
    if(claves.size<10000)claves.set(marca,clave);
  }
  return clave;
}

type Patron={dentro:RegExp;todos:RegExp;final:RegExp};
const patrones=new Map<string,Patron>();
// Encontrar la marca dentro de un nombre normalizado, junta o separada.
export function patronMarca(marca:string){
  const clave=claveMarca(marca),escrita=simple(marca);
  // "Sprite Zero" como marca no debe borrar "zero" del nombre: es la variante.
  const formas=[...new Set(escrita.startsWith(clave)?[clave]:[escrita,clave])].filter(s=>/^[a-z0-9]+$/.test(s));
  const id=formas.join("|");
  let patron=patrones.get(id);
  if(!patron){
    const fuente=formas.length?"\\b(?:"+formas.map(f=>[...f].join(" ?")).join("|")+")\\b":"(?!)";
    patron={dentro:new RegExp(fuente),todos:new RegExp(fuente,"g"),final:new RegExp(" "+fuente+"$")};
    if(patrones.size<10000)patrones.set(id,patron);
  }
  return patron;
}

const mayuscula=(s:string)=>s.split(/\s+/).map((p,i)=>i&&/^(?:de|del|la|las|los|el|y|e)$/.test(p)?p:p.charAt(0).toUpperCase()+p.slice(1)).join(" ");
// Elegir para cada marca una escritura del catálogo: con tildes, con mayúsculas y la más usada.
export function nombresMarca(marcas:Iterable<string|null>){
  const usos=new Map<string,number>();
  for(const m of marcas)if(m?.trim())usos.set(m,(usos.get(m)??0)+1);
  const mejores=new Map<string,{nombre:string;puntos:number[]}>();
  for(const [m,n] of usos){
    const clave=claveMarca(m),nombre=m.trim().replace(/\s+/g," ").replace(/[´`’]/g,"'");
    const puntos=[Number(simple(m)===clave),Number(/[\u0300-\u036f]/.test(nombre.normalize("NFD"))),Number(nombre!==nombre.toLowerCase()),n];
    const previo=mejores.get(clave);
    const i=previo?puntos.findIndex((p,j)=>p!==previo.puntos[j]):0;
    if(!previo||(i<0?nombre<previo.nombre:puntos[i]!>previo.puntos[i]!))mejores.set(clave,{nombre,puntos});
  }
  return new Map([...mejores].map(([k,{nombre}])=>[k,nombre===nombre.toLowerCase()?mayuscula(nombre):nombre]));
}
