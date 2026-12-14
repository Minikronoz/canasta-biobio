export type Lectura = {dia:string; precio:number};
export type Senal = "minimo" | "bajo" | "habitual" | "alto";
export type Evaluacion = {estado:Senal; promedio:number; minimo:number; dias:number; variacion:number}
  | {estado:"insuficiente" | "antiguo"};

// La fecha local ya está consolidada en Chile. Restar fechas de calendario evita
// que el horario de verano cambie los límites de la ventana.
export function diasAntes(dia:string,n:number){
  const fecha=new Date(dia);
  fecha.setUTCDate(fecha.getUTCDate()-n);
  return fecha.toISOString().slice(0,10);
}

export function evaluarPrecio(hoy:string, dia:string, precio:number|null, minimo:number|null, serie:Lectura[]):Evaluacion|null{
  if(!precio || precio<=0 || !Number.isSafeInteger(precio) || !dia || dia>hoy)return null;
  if(dia<diasAntes(hoy,2))return {estado:"antiguo"};
  const inicio=diasAntes(dia,30);
  const previas=serie.filter(l=>l.dia>=inicio && l.dia<dia && Number.isSafeInteger(l.precio) && l.precio>0);
  if(previas.length<2 || !minimo || minimo<=0)return {estado:"insuficiente"};
  const suma=previas.reduce((total,l)=>total+l.precio,0);
  const dias=previas.length;
  const cambio=precio*dias-suma;
  // Evitar etiquetar como oferta un mínimo que se repite sin una baja relevante.
  const estado=cambio*100<=-5*suma?(precio===minimo?"minimo":"bajo"):
    cambio*100>=5*suma?"alto":"habitual";
  return {estado, promedio:Math.round(suma/dias), minimo, dias, variacion:Math.round(cambio*1000/suma)/10};
}
