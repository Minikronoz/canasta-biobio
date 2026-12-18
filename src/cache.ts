// Un solo lector reconstruye la instantánea. Las visitas que coinciden con
// la renovación usan el último resultado válido durante un plazo acotado.
export function cacheRenovable<T>(cargar:()=>Promise<T>,vida:number,margen:number,ahora=Date.now,clave=()=>""){
  let lista:Promise<T>|undefined,pendiente:Promise<T>|undefined;
  let renovar=0,limite=0;
  let actual=clave();
  return function leer():Promise<T>{
    const siguiente=clave();
    if(actual!==siguiente){
      // Si cambia el día durante una renovación, esperar antes de construir
      // otra versión. La petición nueva nunca recibe el catálogo de ayer.
      if(pendiente)return pendiente.then(leer,leer);
      lista=undefined;
      renovar=limite=0;
      actual=siguiente;
    }
    const instante=ahora();
    if(lista && instante<renovar)return lista;
    if(!pendiente){
      pendiente=cargar().then(valor=>{
        renovar=ahora()+vida;
        limite=renovar+margen;
        lista=Promise.resolve(valor);
        pendiente=undefined;
        return valor;
      },error=>{
        pendiente=undefined;
        renovar=Math.min(limite,ahora()+15000);
        throw error;
      });
    }
    if(lista && instante<limite){
      void pendiente.catch(()=>{});
      return lista;
    }
    return pendiente;
  };
}
