export function calcularPrecioLitro(nombre: string, precio: number | null) {
  if (!precio || /\b(?:pack|unid(?:ad(?:es)?)?|un|botellas|latas)\b|\d\s*[x×]|[x×]\s*\d/i.test(nombre)) return null;
  const cantidades = [...nombre.matchAll(/\b(\d+(?:[.,]\d+)?)\s*(ml|cc|cl|lt?s?|litros?)\b/gi)];
  if (cantidades.length !== 1) return null;
  const [, numero, unidad] = cantidades[0]!;
  if (!numero || !unidad || /^\d{1,3}[.,]\d{3}$/.test(numero)) return null;
  const escala = /^(ml|cc)$/i.test(unidad) ? 1000 : /^cl$/i.test(unidad) ? 100 : 1;
  const litros = Number(numero.replace(",", ".")) / escala;
  return litros > 0 ? Math.round(precio / litros) : null;
}

export function formatoBebida(nombre:string, limitePack=1500){
  const texto=nombre.toLowerCase();
  if (/[+]|vasos?|garzas?|copas?/.test(texto)) return null;
  const volumenes=[...texto.matchAll(/(\d+(?:[.,]\d+)?)\s*(ml|cc|cl|lt?s?|litros?)\b/g)];
  if(volumenes.length!==1)return null;
  const [,valor,unidad]=volumenes[0]!;
  if(!valor || !unidad || /[.,]\d{3}$/.test(valor))return null;
  const ml=Math.round(Number(valor.replace(",",".")) * (/^l/.test(unidad)?1000:unidad==="cl"?10:1));
  const cantidades=[...texto.matchAll(/\b(\d+)\s*(?:un(?:id(?:ad(?:es)?)?)?\b|latas\b|botellas\b|[x×]\s*(?=\d))/g)];
  if(cantidades.length>1 || (!cantidades.length && /pack|latas|botellas|[x×]\s*\d/.test(texto)))return null;
  const unidades=Number(cantidades[0]?.[1]??1);
  if(unidades<1 || unidades>100 || ml<50 || ml>5000 || (unidades>1 && ml>limitePack))return null;
  return {unidades,ml};
}
