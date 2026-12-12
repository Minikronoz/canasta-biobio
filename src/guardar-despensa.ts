import {diaChile,indiceDiario,opcionesDiarias} from "./dia.js";
import { MongoClient, ObjectId } from "mongodb";

interface Item {
  url: string;
  name: string;
  brand?: { name: string } | null | undefined;
  image?: string | null | undefined;
  offers?: { price?: number | null | undefined; availability?: string | null | undefined } | null | undefined;
  precioLitroPublicado: number | null;
  pagina: number;
  fuente: string;
  observadoEn: Date;
}

export async function guardarDespensa(uri: string, cadena: string, contexto: { alcance: string; sucursalId: string | null }, items: Item[], tarjetas: number, categoria = "despensa") {
  const ejecucionId = new ObjectId();
  const cliente = new MongoClient(uri, { serverSelectionTimeoutMS: 15000 });
  try {
    const db = cliente.db("canasta_biobio");
    const productos = db.collection("productos");
    const observaciones = db.collection("observaciones");
    await observaciones.createIndex(indiceDiario,opcionesDiarias);
    await cliente.withSession(session => session.withTransaction(async () => {
      await productos.bulkWrite(items.map(item => ({
        updateOne: {
          filter: { cadena, url: item.url },
          update: { $set: { nombre: item.name, marca: item.brand?.name ?? null, imagen: item.image ?? null } },
          upsert: true,
        },
      })), { session });
      const docs = await productos.find({ cadena, url: { $in: items.map(i => i.url) } },
        { session, projection: { url: 1 } }).toArray();
      const ids = new Map(docs.map(doc => [doc["url"], doc._id]));
      await observaciones.bulkWrite(items.map(item => {
        const productoId = ids.get(item.url);
        if (!productoId) throw new Error("No se encontró el producto recién guardado.");
        const estado = item.offers?.availability?.split("/").pop();
        const filter={productoId,...contexto,dia:diaChile(item.observadoEn)};
        const datos={
          ejecucionId, categoria, fuente: item.fuente, pagina: item.pagina,
          precioLitroPublicado: item.precioLitroPublicado, precioCLP: item.offers?.price ?? null, moneda: "CLP",
          disponibilidad: estado === "InStock" ? "disponible" : estado === "OutOfStock" ? "agotado" : "desconocida",
        };
        return {updateOne:{filter, update:{$set:datos}, upsert:true}};
      }), { session });
    }));
    const [resumen] = await observaciones.aggregate([
      { $match: { ejecucionId, ...contexto } },
      { $lookup: { from: "productos", localField: "productoId", foreignField: "_id", as: "producto" } },
      { $match: { "producto.0": { $exists: true } } },
      { $group: { _id: null, vinculadas: { $sum: 1 }, agotados: { $sum: { $cond: [{ $eq: ["$disponibilidad", "agotado"] }, 1, 0] } }, conPrecio: { $sum: { $cond: [{ $gt: ["$precioCLP", 0] }, 1, 0] } } } },
    ]).toArray();
    if (resumen?.["vinculadas"] !== items.length) throw new Error("La verificación posterior a la importación quedó incompleta.");
    console.log("Ejecución", ejecucionId.toHexString(), "| Observaciones vinculadas:", items.length, "| Con precio:", resumen["conPrecio"], "| Páginas:", new Set(items.map(i => i.pagina)).size, "| Tarjetas:", tarjetas, "| Agotados:", resumen["agotados"]);
  } finally {
    await cliente.close();
  }
}
