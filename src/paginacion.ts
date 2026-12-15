// La tienda puede publicar o retirar fichas mientras recorremos el pasillo.
// Comparar siempre contra el primer total evita aceptar una deriva acumulada.
export class Paginacion {
  private inicial=0;
  maximo=0;
  constructor(private tamano:number,private limite=10000){}
  actualizar(total:number,pagina:number){
    if(!Number.isSafeInteger(total)||total<1||total>this.limite)throw Error("Total de fichas inválido");
    if(!this.inicial)this.inicial=total;
    const tolerancia=Math.min(10,Math.ceil(this.inicial*0.02));
    if(Math.abs(total-this.inicial)>tolerancia)
      throw Error("Cambio excesivo del catálogo: "+this.inicial+" a "+total);
    this.maximo=Math.max(this.maximo,total);
    const paginas=Math.ceil(total/this.tamano);
    const esperadas=Math.max(0,Math.min(this.tamano,total-(pagina-1)*this.tamano));
    if(total!==this.inicial)console.log("Página",pagina,"total ajustado",this.inicial,"a",total);
    return {paginas,esperadas};
  }
  comprobar(unicos:number){
    if(!this.maximo||unicos<Math.ceil(this.maximo*0.95)||unicos>this.maximo+10)
      throw Error("Cobertura fuera de rango: "+unicos+" de "+this.maximo);
    if(unicos!==this.maximo)console.warn("::warning::Cobertura web "+unicos+" de "+this.maximo);
  }
}
