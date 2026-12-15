// Un solo lector reconstruye la instantánea. Las visitas que coinciden con
// la renovación usan el último resultado válido durante un plazo acotado.
export function cacheRenovable<T>(cargar:()=>Promise<T>,vida:number,margen:number,ahora=Date.now){
  let lista:Promise<T>|undefined,pendiente:Promise<T>|undefined;
  let renovar=0,limite=0;
  return ()=>{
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
