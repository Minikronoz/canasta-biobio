import { MongoClient } from "mongodb";
import process from "node:process";

async function auditar() {
  const uri = process.env["MONGODB_URI"];
  if (!uri) throw new Error("Falta MONGODB_URI");
  const cliente = new MongoClient(uri);
  try {
    const db = cliente.db("canasta_biobio");
    const productos = new Map<string, string>();
    const urls = new Set<string>();
    const observados = new Set<string>();
    const claves = new Set<string>();
    let errores = 0, observaciones = 0;
    for await (const p of db.collection("productos").find()) {
      const url = p["url"];
      const cadena = p["cadena"];
      const dominio = cadena === "jumbo" ? "https://www.jumbo.cl/"
        : cadena === "santa-isabel" ? "https://www.santaisabel.cl/" : ({unimarc:"https://www.unimarc.cl/",acuenta:"https://www.acuenta.cl/",alvi:"https://www.alvi.cl/",lider:"https://super.lider.cl/",tottus:"https://www.tottus.cl/"} as Record<string,string>)[cadena];
      if (!dominio || typeof p["nombre"] !== "string" || !p["nombre"].trim() ||
          typeof url !== "string" || !(url.startsWith(dominio) || (cadena==="lider" && url.startsWith("https://www.lider.cl/"))) || urls.has(url)) errores++;
      urls.add(url);
      productos.set(String(p._id), cadena);
    }
    for await (const o of db.collection("observaciones").find()) {
      const id = String(o["productoId"]);
      const clave = JSON.stringify([id,o["dia"]??o["ejecucionId"],o["alcance"],o["sucursalId"]]);
      const precio = o["precioCLP"];
      const cadena = productos.get(id);
      const contexto = (o["alcance"] === "web" && o["sucursalId"] === null && ["jumbo","santa-isabel","unimarc","lider","tottus","acuenta","alvi"].includes(cadena??"")) ||
        (o["alcance"] === "sucursal" &&
          ((cadena === "jumbo" && o["sucursalId"] === "jumbo-hualpen") ||
            (cadena === "santa-isabel" && o["sucursalId"] === "santa-isabel-collao")));
      if (!productos.has(id) || claves.has(clave) || !o["ejecucionId"] || !contexto ||
          (!(o["observadoEn"] instanceof Date) && !/^\d{4}-\d{2}-\d{2}$/.test(o["dia"]??"")) || o["moneda"] !== "CLP" ||
          (precio !== null && (!Number.isSafeInteger(precio) || precio <= 0)) ||
          !["disponible","agotado","desconocida"].includes(o["disponibilidad"])) errores++;
      observaciones++;
      claves.add(clave);
      observados.add(id);
    }
    for (const id of productos.keys()) if (!observados.has(id)) errores++;
    console.log({ productos: productos.size, observaciones, errores });
    if (errores) process.exitCode = 1;
  } finally {
    await cliente.close();
  }
}
auditar().catch(() => {console.error("No se completó la auditoría de Atlas."); process.exitCode = 1;});
