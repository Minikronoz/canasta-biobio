import type { Db } from "mongodb";

const basicos = [
  ["Arroz Tucapel grado 2 · 1 kg", "Arroz Grado 2 Tucapel Blue Grano Largo y Delgado 1 kg", "Arroz Tucapel blue bonnet G2 1 Kg", "tucapel"],
  ["Azúcar blanca Iansa · 1 kg", "Azúcar Blanca Iansa 1 kg", "Azúcar blanca Iansa 1 Kg", "iansa"],
  ["Spaghetti N°5 Carozzi · 400 g", "Pasta Spaghetti N°5 Carozzi 400 g", "Pasta spaghetti N° 5 Carozzi 400 g", "carozzi"],
  ["Salsa italiana Pomarola · 200 g", "Salsa de Tomate Pomarola Italiana 200 g", "Salsa de tomate Pomarola italiana 200 g", "pomarola"],
  ["Aceite vegetal Natura · 900 ml", "Aceite Vegetal Natura 900 ml", "Aceite vegetal Natura 900 ml", "natura"],
  ["Harina sin polvos Mont Blanc · 1 kg", "Harina Mont Blanc Sin Polvos de Hornear 1 kg", "Harina Mont Blanc sin polvos 1 Kg", "mont blanc"],
  ["Lentejas Banquete de 6 mm · 1 kg", "Lentejas Banquete 6 mm 1 kg", "Lentejas Banquete 6 mm 1 Kg", "banquete"],
  ["Garbanzos sin piel Banquete · 1 kg", "Garbanzos Banquete Medianos Sin Piel 1 kg", "Garbanzos sin piel Banquete 1 Kg", "banquete"],
  ["Porotos tórtola Banquete · 1 kg", "Porotos Tórtola Banquete 1 kg", "Poroto tórtola Banquete 1 Kg", "banquete"],
  ["Vinagre de manzana Traverso · 500 ml", "Vinagre Manzana Traverso 500 ml", "Vinagre manzana Traverso 500 ml", "traverso"],
  ["Atún en agua Robinson Crusoe · 140 g netos", "Atún Lomitos en Agua 91 g drenado, 140 g neto", "Atún lomito Robinson Crusoe en agua 140 g neto - 91 g drenado", "robinson crusoe"],
  ["Leche condensada Nestlé · 397 g", "Leche Condensada Nestlé Azucarada Tarro 397 g", "Leche condensada Nestlé azucarada lata 397 g", "nestle"],
  ["Levadura seca Collico · 125 g", "Levadura Seca Collico 125 g", "Levadura seca Collico 125 g", "collico"],
  ["Crema de choclo Maggi · 79 g", "Crema Maggi Choclo 79 g", "Crema Maggi choclo sobre 79 g", "maggi"],
  ["Duraznos en cubitos Wasil · 380 g netos", "Duraznos en Cubitos Wasil 200 g drenado, 380 g neto", "Duraznos Wasil en cubitos tetra 380 g neto - 200 g drenado", "wasil"],
] as const;
const tiendas = [
  { nombre: "Jumbo Hualpén", cadena: "jumbo", sucursalId: "jumbo-hualpen" },
  { nombre: "Santa Isabel Collao", cadena: "santa-isabel", sucursalId: "santa-isabel-collao" },
  { nombre: "Unimarc · Web general", cadena: "unimarc", sucursalId: null },
];

export async function obtenerReferencia(db: Db) {
  const productos = await db.collection("productos").find({
    nombre: { $in: basicos.flatMap(([, local, web]) => [local, web]) },
  }, { projection: { nombre: 1, marca: 1, cadena: 1, url: 1 } }).toArray();
  const fechas = new Set<string>();
  const series = await Promise.all(tiendas.map(async tienda => {
    const items = basicos.map(([, local, web, marca]) => {
      const opciones = productos.filter(p => p["cadena"] === tienda.cadena &&
        p["marca"]?.toLowerCase().normalize("NFD").replace(/\p{M}/gu, "") === marca && p["nombre"] === (tienda.sucursalId ? local : web));
      return opciones.length === 1 ? opciones[0] : undefined;
    });
    const observaciones = await db.collection("observaciones").aggregate([
      { $match: { productoId: { $in: items.flatMap(p => p ? [p._id] : []) }, sucursalId: tienda.sucursalId, alcance: tienda.sucursalId ? "sucursal" : "web" } },
      { $sort: { observadoEn: 1, _id: 1 } },
      { $group: { _id: { id: "$productoId", dia: { $dateToString: { date: "$observadoEn", format: "%Y-%m-%d", timezone: "America/Santiago" } } }, precio: { $last: "$precioCLP" }, estado: { $last: "$disponibilidad" } } },
    ]).toArray();
    const precios = observaciones.map(o => {
      fechas.add(o._id.dia);
      return { dia: o._id.dia, item: items.findIndex(p => p?._id.equals(o._id.id)), precio: o["estado"] === "disponible" && o["precio"] > 0 ? o["precio"] : null };
    });
    return { nombre: tienda.nombre, productos: items.map(p => p ? { nombre: p["nombre"], url: p["url"] } : null), precios };
  }));
  return { basicos: basicos.map(([nombre]) => nombre), fechas: [...fechas].sort().reverse(), tiendas: series };
}
