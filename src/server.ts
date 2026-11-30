import express from "express";

const app = express();
const port = Number(process.env.PORT ?? 3000);

app.get("/api/estado", (_req, res) => {
  res.json({ proyecto: "Canasta Biobío", region: "Biobío", estado: "ok" });
});

app.listen(port, () => {
  console.log(`Canasta Biobío disponible en http://localhost:${port}`);
});