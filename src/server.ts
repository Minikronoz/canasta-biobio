import { obtenerReferencia } from "./referencia.js";
import { calcularPrecioLitro } from "./precio-litro.js";
import express from "express";
import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import process from "node:process";
import { ObjectId, MongoClient, MongoServerSelectionError, MongoError } from "mongodb";

if (existsSync(".env")) process.loadEnvFile(".env");
function registrarError(error: unknown) {
  const causas = error instanceof MongoServerSelectionError && error.reason
    ? [...error.reason.servers.values()].map(s => s.error?.cause?.name + "/" + (s.error?.cause as NodeJS.ErrnoException)?.code)
    : [];
  console.error("Consulta Atlas", error instanceof Error ? error.name : "Error", error instanceof MongoError ? error.code : "", causas);
}

const app = express();
const port = Number(process.env.PORT ?? 3000);
const uri = process.env["MONGODB_URI"];
const cliente = uri ? new MongoClient(uri, { serverSelectionTimeoutMS: 15000, family: 4 }) : null;
app.get("/api/estado", (_req, res) => {
  res.json({ proyecto: "Canasta Biobío", region: "Biobío", estado: "ok" });
});
const sucursales = new Map([
  ["hualpen", "jumbo-hualpen"],
  ["collao", "santa-isabel-collao"],
]);

app.get("/api/:origen/actualizacion", async (req, res) => {
  const sucursalId = sucursales.get(req.params.origen);
  if (!sucursalId) {
    res.status(404).json({ error: "Sucursal desconocida" });
    return;
  }
  try {
    if (!cliente) throw new Error("Falta la conexión");
    const ultima = await cliente.db("canasta_biobio").collection("observaciones").findOne(
      { alcance: "sucursal", sucursalId },
      { sort: { observadoEn: -1 }, projection: { observadoEn: 1 } },
    );
    res.json({ observadoEn: ultima?.["observadoEn"] ?? null });
  } catch (error) {
    registrarError(error);
    res.status(503).json({ error: "Fecha no disponible" });
  }
});
app.get("/api/referencia", async (_req, res) => {
  try {
    if (!cliente) throw new Error("Falta la conexión");
    res.json(await obtenerReferencia(cliente.db("canasta_biobio")));
  } catch (error) {
    registrarError(error);
    res.status(503).json({ error: "No se pudo cargar la canasta de referencia." });
  }
});
app.get("/api/productos", async (req, res) => {
  const origen = req.query["origen"] ?? "hualpen";
  const sucursalId = typeof origen === "string" ? sucursales.get(origen) : undefined;
  const cadenaWeb = origen === "web" ? "jumbo" : origen === "unimarc-web" ? "unimarc" : null;
  if (!sucursalId && !cadenaWeb) {
    res.status(400).json({ error: "Origen desconocido" });
    return;
  }
  try {
    if (!cliente) throw new Error("Falta la conexión");
    const filtro = cadenaWeb ? { alcance: "web", sucursalId: null } : { alcance: "sucursal", sucursalId };
    const productos = await cliente.db("canasta_biobio").collection("observaciones").aggregate([
      { $match: filtro },
      { $sort: { productoId: 1, observadoEn: -1, _id: -1 } },
      { $group: { _id: "$productoId", obs: { $first: "$$ROOT" } } },
      { $lookup: { from: "productos", localField: "_id", foreignField: "_id", as: "producto" } },
      { $unwind: "$producto" },
      ...(cadenaWeb ? [{ $match: { "producto.cadena": cadenaWeb } }] : []),
      { $project: { _id: 0, id: { $toString: "$_id" }, nombre: "$producto.nombre", marca: "$producto.marca", imagen: "$producto.imagen", url: "$producto.url",
        precioLitroPublicado: "$obs.precioLitroPublicado", precio: "$obs.precioCLP", disponibilidad: "$obs.disponibilidad", observadoEn: "$obs.observadoEn" } },
      { $sort: { nombre: 1, url: 1 } },
    ]).toArray();
    res.json(productos.map(p => ({
      ...p,
      disponibilidad: origen === "unimarc-web" && p["disponibilidad"] === "disponible" ? "publicado" : p["disponibilidad"],
      precioLitro: p["precioLitroPublicado"] ?? calcularPrecioLitro(p["nombre"], p["precio"]),
    })));
  } catch (error) {
    registrarError(error);
    res.status(503).json({ error: "El catálogo no está disponible en este momento." });
  }
});
app.get("/api/historial/:origen/:id", async (req, res) => {
  const sucursalId = sucursales.get(req.params.origen);
  const webUnimarc = req.params.origen === "unimarc-web";
  if ((!sucursalId && !webUnimarc) || !/^[a-f0-9]{24}$/i.test(req.params.id)) {
    res.status(400).json({error: "Producto o sucursal inválidos"});
    return;
  }
  try {
    if (!cliente) throw new Error("Falta la conexión");
    const productoId = new ObjectId(req.params.id);
    if (webUnimarc && !await cliente.db("canasta_biobio").collection("productos").findOne({ _id: productoId, cadena: "unimarc" }, { projection: { _id: 1 } })) {
      res.json([]);
      return;
    }
    const puntos = await cliente.db("canasta_biobio").collection("observaciones")
      .find({ productoId, sucursalId: webUnimarc ? null : sucursalId, alcance: webUnimarc ? "web" : "sucursal", precioCLP: {$gt: 0} },
        { projection: {_id: 0, observadoEn: 1, precioCLP: 1} })
      .sort({ observadoEn: 1, _id: 1 }).toArray();
    res.json(puntos);
  } catch (error) {
    registrarError(error);
    res.status(503).json({error: "Historial no disponible"});
  }
});
app.get("/chart.js", (_req,res) => res.sendFile(fileURLToPath(new URL("../node_modules/chart.js/dist/chart.umd.js", import.meta.url))));
app.get("/catalogo.html", (req, res, next) => {
  if (req.query["origen"]) return next();
  res.sendFile(fileURLToPath(new URL("../public/index.html", import.meta.url)));
});
app.use(express.static(fileURLToPath(new URL("../public/", import.meta.url))));
app.listen(port, () => console.log(`Canasta Biobío disponible en http://localhost:${port}`));
