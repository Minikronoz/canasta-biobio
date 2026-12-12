import {indiceDiario,opcionesDiarias} from "./dia.js";
import { MongoClient } from "mongodb";
import process from "node:process";

async function inicializar() {
  const uri = process.env["MONGODB_URI"];
  if (!uri) throw new Error("Configura MONGODB_URI en el archivo .env del proyecto.");

  const cliente = new MongoClient(uri, { serverSelectionTimeoutMS: 10000 });
  try {
    await cliente.connect();
    const db = cliente.db("canasta_biobio");
    await db.collection("productos").createIndex(
      { cadena: 1, url: 1 }, { unique: true },
    );
    const observaciones = db.collection("observaciones");
    await observaciones.createIndex(indiceDiario,opcionesDiarias);
    await observaciones.createIndex(
      { productoId: 1, alcance: 1, sucursalId: 1, ejecucionId: 1 },
      { unique: true },
    );
    await observaciones.createIndex(
      { productoId: 1, alcance: 1, sucursalId: 1, observadoEn: -1 },
    );
    console.log("Base canasta_biobio lista. Colecciones e índices verificados.");
  } finally {
    await cliente.close();
  }
}

inicializar().catch((error: unknown) => {
  if (!process.env["MONGODB_URI"]) {
    console.error("Falta MONGODB_URI en .env.");
  } else {
    console.error("No se pudo inicializar MongoDB. Revisa la conexión, la IP y los permisos.", error instanceof Error ? error.name : "");
  }
  process.exitCode = 1;
});
