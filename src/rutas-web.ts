export const rutasCuenta:Record<string,[string,string]>={
  snacks:["snacks","papas-fritas-y-picoteo/51"],
  desayuno:["snacks","desayuno-y-dulces/44"],
  bebe:["bebe","mundo-bebe/09"],
  belleza:["higiene","belleza/99"],
  hogar:["hogar","hogar-entretencion-y-tecnologia/47"],
  huevos:["huevos","frescos-y-lacteos/huevos-y-mantequillas/07/0702"],
  postres:["postres","frescos-y-lacteos/postres/07/0706"],
  preparados:["preparados","frescos-y-lacteos/platos-preparados/07/0709"],
  despensa:["despensa","despensa/05"],
  bebidas:["bebidas","bebidas-aguas-y-jugos/02"],
  botilleria:["bebidas","la-boti/80"],
  limpieza:["limpieza","aseo-y-limpieza/11"],
  congelados:["congelados","congelados/04"],
  carnes:["carnes","carnes-y-pescados/03"],
  lacteos:["lacteos","frescos-y-lacteos/leches-y-cremas/07/0703"],
  yoghurt:["lacteos","frescos-y-lacteos/yoghurt/07/0708"],
  quesos:["quesos","frescos-y-lacteos/quesos-y-quesillos/07/0707"],
  cecinas:["cecinas","frescos-y-lacteos/fiambreria/07/0701"],
  frutas:["frutas","frutas-y-verduras/06"],
  panaderia:["panaderia","panaderia-y-pasteleria/10"],
  mascotas:["mascotas","mascotas/88"],
  higiene:["higiene","higiene-y-cuidado-personal/98"]
};
export const rutasAlvi:Record<string,[string,string]>={
  snacks:["snacks","confiteria-y-snacks"],
  bebe:["bebe","mundo-bebe"],
  hogar:["hogar","hogar"],
  refrigerados:["refrigerados","lacteos-refrigerados-y-huevos"],
  despensa:["despensa","abarrotes"],
  lacteos:["lacteos","lacteos-refrigerados-y-huevos/leches-liquidas"],
  yoghurt:["lacteos","lacteos-refrigerados-y-huevos/yoghurt"],
  quesos:["quesos","lacteos-refrigerados-y-huevos/quesos"],
  cecinas:["cecinas","fiambreria"],
  congelados:["congelados","congelados"],
  carnes:["carnes","carniceria"],
  bebidas:["bebidas","bebidas"],
  botilleria:["bebidas","cervezas-vinos-y-licores"],
  limpieza:["limpieza","aseo-y-limpieza"],
  frutas:["frutas","frutas-y-verduras"],
  panaderia:["panaderia","panaderia-y-reposteria"],
  mascotas:["mascotas","mascotas"],
  higiene:["higiene","cuidado-e-higiene-personal"]
};

export function seccion(rutas:typeof rutasCuenta,args:string[]){
  const clave=args.find(a=>a.startsWith("--categoria="))?.slice(12)??"despensa";
  if(!Object.hasOwn(rutas,clave))throw Error("Categoría no admitida para esta tienda");
  return rutas[clave]!;
}
