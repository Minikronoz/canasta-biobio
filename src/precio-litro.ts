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
