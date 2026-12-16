export function edadPrecio(hoy:string,dia:string){
  const dias=(Date.parse(hoy)-Date.parse(dia))/86400000;
  return Number.isInteger(dias)&&dias>=0?dias:-1;
}
export function caida(actual:number,anterior:number){
  return anterior>0 && actual*100<=anterior*85;
}
export function horario(inicio:number){
  const partes=new Intl.DateTimeFormat("en-GB",{timeZone:"America/Santiago",hour:"2-digit",minute:"2-digit",hourCycle:"h23"}).format(inicio);
  const diferencia=Number(partes.slice(0,2))*60+Number(partes.slice(3))-540;
  return {hora:partes,diferencia,alerta:diferencia<0||diferencia>30};
}
