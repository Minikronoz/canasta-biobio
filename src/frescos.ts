// El nombre llega en minúsculas y sin tildes. No se deduce el peso por el precio.
export const frescos=["lacteos","quesos","cecinas"];
// Los pasillos de origen también incluyen accesorios y otros alimentos.
export function fueraDeSeccion(categoria:string,n:string){
  if(categoria==="quesos")return /^(?:mayonesa|plato|set|tofu|hermetico|salero|mondadientes|pasta de yogurt|tabla la hacienda)\b/.test(n);
  if(categoria==="cecinas")return /^endulzante\b/.test(n);
  if(categoria==="lacteos")return /^(?:pack\s+)?(?:huevos?|clara de huevo|espumador|saborizante|cacao|chocolate|compotas?|pure de fruta|pure de frutas|manteca|suplemento|alimento|fortificante|ensure|bebida de coco|jalea)\b/.test(n);
  return false;
}

const variedades:Record<string,[string,RegExp][]>={
  lacteos:[
    ["postre",/\b(?:postres?|flan|arroz con leche)\b/],["polvo",/\bleche\b.*\bpolvo\b/],["leche",/\bleches?\b/],
    ["yogur",/\b(?:yogh?urt?s?|kefir|yogu)\b/],["mantequilla",/\b(?:mantequilla|margarina)\b/],
    ["crema",/\bcrema\b/]
  ],
  quesos:[
    ["fresco",/\b(?:quesillo|queso fresco|ricotta)\b/],["crema",/\b(?:crema|cream cheese)\b/],
    ["gauda",/\bg[ao]uda\b/],["mantecoso",/\bmantecoso\b/],["chanco",/\bchanco\b/],
    ["mozzarella",/\bmozz?arella\b/],["cheddar",/\bcheddar\b/],["parmesano",/\b(?:parmesano|parmigiano)\b/],
    ["cabra",/\bcabra\b/],["brie",/\bbrie\b/]
  ],
  cecinas:[
    ["jamon",/\b(?:jamon|prosciutto)\b/],["pechuga",/\bpechuga\b/],
    ["salame",/\b(?:salame|salami|salamin)\b/],["salchicha",/\b(?:salchichas?|vienesas?)\b/],
    ["longaniza",/\b(?:longanizas?|longanicillas?|chorizos?)\b/],["pate",/\bpate\b/],
    ["mortadela",/\bmortadela\b/],["tocino",/\b(?:tocino|bacon)\b/]
  ]
};

function contenido(n:string){
  if(/\+|\b(?:aprox|aproximado|hasta|gratis)\b|\d\s*-\s*\d/.test(n))return null;
  const medidas=[...n.matchAll(/(\d+(?:[.,]\d+)?)\s*(kgs?|kilos?|kilogramos?|grs?|g|gramos?|ml|cc|cl|lt?s?|litros?)\b/g)];
  if(medidas.length!==1)return null;
  const [medida,valor,unidad]=medidas[0]!;
  if(!valor || !unidad || /[.,]\d{3}$/.test(valor))return null;
  const antes=n.slice(0,medidas[0]!.index), despues=n.slice(antes.length+medida.length);
  const unidades=[...antes.matchAll(/\b(\d+)\s*(?:un(?:id(?:ad(?:es)?)?)?|uds?)\b/g)];
  const por=antes.match(/(\d+)\s*[x×]\s*$/)?.[1] ?? despues.match(/^\s*[x×]\s*(\d+)\b/)?.[1];
  const paquete=/\bpack\b|^caja\s+\d/.test(n);
  const porcion=/\d+\s*(?:un(?:id(?:ad(?:es)?)?)?|uds?)\.?\s*(?:de|x)\s*$/.test(antes);
  if(unidades.length>1 || (por && unidades.length) || (antes.match(/\d\s*[x×]/) && despues.match(/^\s*[x×]/)))return null;
  // "10 un 500 g" indica peso total. Multiplicar solo si hay un formato explícito.
  const packLiquido=/^(?:pack|caja)\s+\d+\s*un/.test(antes) && /^(?:l|ml|cc)/.test(unidad);
  const factor=por ?? (porcion || packLiquido ? unidades[0]?.[1] : paquete?undefined:"1");
  if(!factor || Number(factor)<1 || Number(factor)>100)return null;
  const total=Math.round(Number(valor.replace(",","."))*Number(factor)*(/^[kl]/.test(unidad)?1000:unidad==="cl"?10:1));
  if(total<=0)return null;
  return {base:/^(?:ml|cc|cl|l)/.test(unidad)?"ml":"g",total};
}

export function fichaFresco(categoria:string,n:string){
  const medida=contenido(n);
  const filtros:Record<string,string>={
    tipo:variedades[categoria]!.find(([,patron])=>patron.test(n))?.[0]??"otros",
    venta:/\bgranel\b/.test(n)?"granel":/\benvasad[oa]\b/.test(n)?"envasado":"",
    corte:/\b(?:laminad[oa]s?|lonchas?|laminas?)\b/.test(n)?"laminado":/\b(?:rallad[oa]|hebras)\b/.test(n)?"rallado":/\b(?:trozo|barra|bloque)\b/.test(n)?"trozo":"",
    lactosa:/\b(?:sin lactosa|libre de lactosa|deslactosad[oa])\b/.test(n)?"sin":"",
    grasa:/\bsemi\s*descremad[oa]\b/.test(n)?"semi":/\bdescremad[oa]\b/.test(n)?"descremada":/\benter[oa]\b/.test(n)?"entera":"",
    carne:/\bpavo\b/.test(n)?"pavo":/\bpollo\b/.test(n)?"pollo":/\bcerdo\b/.test(n)?"cerdo":/\b(?:vacuno|res)\b/.test(n)?"vacuno":"",
    preparacion:/\bahumad[oa]s?\b/.test(n)?"ahumado":/\bcocid[oa]s?\b/.test(n)?"cocido":/\basad[oa]s?\b/.test(n)?"asado":""
  };
  return {medida,filtros};
}
