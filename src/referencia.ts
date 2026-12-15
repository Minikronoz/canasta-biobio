import {porDia} from "./dia.js";
import type { Db } from "mongodb";


type Ficha = string | { nombre: string; url: string } | null;
type Catalogo = "cencosud" | "unimarc" | "acuenta" | "alvi";
type Basico = { nombre: string; marca: string } & Record<Catalogo,Ficha>;

// La URL distingue Blue Bonnet de Gran Selección (mismo título en aCuenta)
// y fija el envase Natura de 900 ml que Alvi omite en el título.
const originales: (Basico & {alternativa?:Basico})[] = [
  { nombre: "Arroz Tucapel Blue Bonnet grado 2 · 1 kg", marca: "tucapel",
    cencosud: "Arroz Grado 2 Tucapel Blue Grano Largo y Delgado 1 kg", unimarc: "Arroz Tucapel blue bonnet G2 1 Kg",
    acuenta: {"nombre":"Arroz Grado 2 Grano Largo Bolsa 1 kg Tucapel","url":"https://www.acuenta.cl/p/arroz-grado-2-grano-largo-bolsa-1-kg-tucapel-2411"}, alvi: "Arroz Tucapel blue bonnet G2 1 Kg" },
  { nombre: "Azúcar blanca Iansa · 1 kg", marca: "iansa",
    cencosud: "Azúcar Blanca Iansa 1 kg", unimarc: "Azúcar blanca Iansa 1 Kg",
    acuenta: "Azúcar Blanca Granulada Bolsa 1 Kg Iansa", alvi: "Azúcar blanca Iansa 1 Kg" },
  { nombre: "Spaghetti N°5 Carozzi · 400 g", marca: "carozzi",
    cencosud: "Pasta Spaghetti N°5 Carozzi 400 g", unimarc: "Pasta spaghetti N° 5 Carozzi 400 g",
    acuenta: "Fideo Pasta Spaghetti N°5 Bolsa 400 g Carozzi", alvi: "Pasta spaghetti N° 5 Carozzi 400 g" },
  { nombre: "Salsa italiana Pomarola · 200 g", marca: "pomarola",
    cencosud: "Salsa de Tomate Pomarola Italiana 200 g", unimarc: "Salsa de tomate Pomarola italiana 200 g",
    acuenta: "Salsa de Tomate Italiana Doypack 200 g Pomarola", alvi: "Salsa de tomate Pomarola italiana 200 g" },
  { nombre: "Aceite vegetal Natura · 900 ml", marca: "natura",
    alternativa: { nombre:"Aceite de maravilla Chef · 1 L", marca:"chef",
      cencosud:"Aceite de Maravilla Chef 1 L", unimarc:"Aceite Chef maravilla 0% colesterol 1 L",
      acuenta:"Aceite De Maravilla Botella Botella 1 L Chef", alvi:"Aceite Chef maravilla 0% colesterol 1 L" },
    cencosud: "Aceite Vegetal Natura 900 ml", unimarc: "Aceite vegetal Natura 900 ml",
    acuenta: null, alvi: {"nombre":"Aceite vegetal botella","url":"https://www.alvi.cl/product/aceite-vegetal-7"} },
  { nombre: "Harina sin polvos Mont Blanc · 1 kg", marca: "mont blanc",
    cencosud: "Harina Mont Blanc Sin Polvos de Hornear 1 kg", unimarc: "Harina Mont Blanc sin polvos 1 Kg",
    acuenta: "Harina Sin Polvos De Hornear Bolsa 1 Kg Mont Blanc", alvi: "Harina Mont Blanc sin polvos 1 Kg" },
  { nombre: "Lentejas Banquete de 6 mm · 1 kg", marca: "banquete",
    cencosud: "Lentejas Banquete 6 mm 1 kg", unimarc: "Lentejas Banquete 6 mm 1 Kg",
    acuenta: "Lentejas 6 mm Bolsa 1 Kg Banquete", alvi: "Lentejas Banquete 6 mm 1 Kg" },
  { nombre: "Garbanzos sin piel Banquete · 1 kg", marca: "banquete",
    cencosud: "Garbanzos Banquete Medianos Sin Piel 1 kg", unimarc: "Garbanzos sin piel Banquete 1 Kg",
    acuenta: "Garbanzos sin Piel Bolsa 1 Kg Banquete", alvi: "Garbanzos sin piel Banquete 1 Kg" },
  { nombre: "Porotos tórtola Banquete · 1 kg", marca: "banquete",
    cencosud: "Porotos Tórtola Banquete 1 kg", unimarc: "Poroto tórtola Banquete 1 Kg",
    acuenta: "Poroto Tórtola Bolsa 1 Kg Banquete", alvi: "Poroto tórtola Banquete 1 Kg" },
  { nombre: "Vinagre de manzana Traverso · 500 ml", marca: "traverso",
    cencosud: "Vinagre Manzana Traverso 500 ml", unimarc: "Vinagre manzana Traverso 500 ml",
    acuenta: "Vinagre de Manzana Botella 500 cc Traverso", alvi: "Vinagre manzana Traverso 500 ml" },
  { nombre: "Atún en agua Robinson Crusoe · 140 g netos", marca: "robinson crusoe",
    alternativa: { nombre:"Porotos negros Banquete · 1 kg", marca:"banquete",
      cencosud:"Porotos Negros Banquete 1 kg", unimarc:"Poroto negro Banquete 1 Kg",
      acuenta:"Poroto Negro Bolsa 1 Kg Banquete", alvi:"Poroto negro Banquete 1 Kg" },
    cencosud: "Atún Lomitos en Agua 91 g drenado, 140 g neto", unimarc: "Atún lomito Robinson Crusoe en agua 140 g neto - 91 g drenado",
    acuenta: null, alvi: "Atún lomito Robinson Crusoe en agua 140 g neto - 91 g drenado" },
  { nombre: "Leche condensada Nestlé · 397 g", marca: "nestle",
    cencosud: "Leche Condensada Nestlé Azucarada Tarro 397 g", unimarc: "Leche condensada Nestlé azucarada lata 397 g",
    acuenta: "Leche Condensada Tarro 397 g 397 g Nestle", alvi: "Leche condensada Nestlé azucarada lata 397 g" },
  { nombre: "Levadura seca Collico · 125 g", marca: "collico",
    cencosud: "Levadura Seca Collico 125 g", unimarc: "Levadura seca Collico 125 g",
    acuenta: "Levadura Seca 125 g Collico", alvi: "Levadura seca Collico 125 g" },
  { nombre: "Crema de choclo Maggi · 79 g", marca: "maggi",
    alternativa: { nombre:"Crema de espárragos Maggi · 68 g", marca:"maggi",
      cencosud:"Crema Maggi Espárragos 68 g", unimarc:"Crema Maggi de espárragos sobre 68 g",
      acuenta:"Crema de Espárragos (5 Porciones) Sobre 68 g Maggi", alvi:"Crema Maggi de espárragos sobre 68 g" },
    cencosud: "Crema Maggi Choclo 79 g", unimarc: "Crema Maggi choclo sobre 79 g",
    acuenta: "Crema de Choclo (5 Porciones) Sobre 79 g Maggi", alvi: null },
  { nombre: "Duraznos en cubitos Wasil · 380 g netos", marca: "wasil",
    cencosud: "Duraznos en Cubitos Wasil 200 g drenado, 380 g neto", unimarc: "Duraznos Wasil en cubitos tetra 380 g neto - 200 g drenado",
    acuenta: "Duraznos en Cubitos Caja Drenado 200 g - Neto 380 g Wasil", alvi: "Duraznos Wasil en cubitos tetra 380 g neto - 200 g drenado" },
];
const tiendas = [
  { nombre: "Unimarc", cadena: "unimarc", catalogo:"unimarc" },
  { nombre: "Jumbo", cadena: "jumbo", catalogo:"cencosud" },
  { nombre: "Santa Isabel", cadena: "santa-isabel", catalogo:"cencosud" },
  { nombre: "aCuenta", cadena: "acuenta", catalogo:"acuenta" },
  { nombre: "Alvi", cadena: "alvi", catalogo:"alvi" },
] as const;

const titulo=(f:Ficha)=>typeof f==="string"?f:f?.nombre;
const universal = originales.map(b=>b.alternativa ?? b);

// El ranking reutiliza las equivalencias revisadas de las dos canastas.
const equivalencias=new Map<string,{nombre:string;url?:string}>();
for(const b of new Set([...originales,...universal]))for(const t of tiendas){
  const f=b[t.catalogo];
  if(f)equivalencias.set([t.cadena+"-web",b.marca,titulo(f)].join("|"),
    typeof f==="string"?{nombre:b.nombre}:{nombre:b.nombre,url:f.url});
}
export function basicoVerificado(origen:string,p:{marca:string|null;nombre:string;url:string}){
  const marca=p.marca?.trim().toLowerCase().normalize("NFD").replace(/\p{M}/gu,"");
  const f=equivalencias.get([origen,marca,p.nombre].join("|"));
  return f && (!f.url||f.url===p.url)?f.nombre:undefined;
}

export async function obtenerReferencia(db: Db, canasta:"original"|"universal"="original") {
  const basicos=canasta==="universal"?universal:originales;
  const nombres = [...new Set(basicos.flatMap(b=>tiendas.map(t=>titulo(b[t.catalogo]))).filter(Boolean))];
  const productos = await db.collection("productos").find({
    nombre: { $in: nombres },
  }, { projection: { nombre: 1, marca: 1, cadena: 1, url: 1 } }).toArray();
  const fechas = new Set<string>();
  const series = await Promise.all(tiendas.map(async tienda => {
    const items = basicos.map(b => {
      const ficha=b[tienda.catalogo];
      if(!ficha)return undefined;
      const opciones = productos.filter(p => p["cadena"] === tienda.cadena &&
        p["marca"]?.trim().toLowerCase().normalize("NFD").replace(/\p{M}/gu, "") === b.marca &&
        p["nombre"] === titulo(ficha) && (typeof ficha==="string" || ficha.url===p["url"]));
      return opciones.length === 1 ? opciones[0] : undefined;
    });
    const observaciones = await db.collection("observaciones").aggregate([
      { $match: { productoId: { $in: items.flatMap(p => p ? [p._id] : []) }, sucursalId: null, alcance: "web" } },
      ...porDia,
    ]).toArray();
    const precios = observaciones.map(o => {
      fechas.add(o._id.dia);
      return { dia: o._id.dia, item: items.findIndex(p => p?._id.equals(o._id.id)), precio: o["estado"] === "disponible" && o["precio"] > 0 ? o["precio"] : null };
    });
    return { nombre: tienda.nombre, productos: items.map(p => p ? { nombre: p["nombre"], url: p["url"] } : null), precios };
  }));
  return { canasta, basicos: basicos.map(({nombre}) => nombre), fechas: [...fechas].sort().reverse(), tiendas: series };
}
