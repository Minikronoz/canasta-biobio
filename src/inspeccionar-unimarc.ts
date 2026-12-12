import { leerLocalRetiro } from "./local-retiro-unimarc.js";
import { chromium } from "playwright";
import { createInterface } from "node:readline/promises";
import process from "node:process";

const fuente = "https://www.unimarc.cl/category/despensa";
const interactivo = process.argv.includes("--seleccionar");

async function inspeccionar() {
  const navegador = await chromium.launch({ channel: "chrome", headless: !interactivo });
  try {
    const pagina = await navegador.newPage({ locale: "es-CL" });
    const respuesta = await pagina.goto(fuente, { waitUntil: "commit", timeout: 45000 });
    if (!respuesta?.ok()) throw new Error("Unimarc respondió HTTP " + respuesta?.status());
    const terminal = interactivo ? createInterface({ input: process.stdin, output: process.stdout }) : null;
    try {
      if (terminal) await terminal.question("Elige Retiro en tienda, pulsa Confirmar y completa la selección del local. Regresa a Despensa y presiona Enter. ");
      while (true) {
        const local = await leerLocalRetiro(pagina);
        const confirmado = local === "Unimarc Concepción I";
        if (confirmado) console.log("Retiro verificado:", local);
        else if (local) console.log("Otro local de retiro seleccionado:", local);
        else if (await pagina.getByText("Elige un método de entrega", { exact: true }).first().isVisible())
          console.log("Unimarc sigue mostrando «Elige un método de entrega».");
        else console.log("No se pudo identificar el local de retiro activo.");
        if (confirmado || !terminal) break;
        const opcion = await terminal.question("Chrome sigue abierto. Revisa el selector y pulsa Enter para volver a comprobar, o escribe salir: ");
        if (opcion.trim().toLowerCase() === "salir") break;
      }
    } finally {
      terminal?.close();
    }
    const listado = pagina.locator('a[href*="/product/"]');
    await listado.first().waitFor({state: "attached", timeout: 20000});
    const enlaces = await listado.evaluateAll(nodos => [...new Set(nodos.map(n => (n as HTMLAnchorElement).href))]);
    const categorias = await pagina.locator('a[href*="/category/despensa/"]').evaluateAll(nodos =>
      [...new Set(nodos.map(n => (n as HTMLAnchorElement).pathname))]);
    console.log("Categoría de origen:", fuente);
    console.log("Subcategorías enlazadas:", categorias);
    console.log("Fichas enlazadas en esta página:", enlaces.length);
    console.log("Muestra:", enlaces.slice(0, 3));
  } finally {
    await navegador.close();
  }
}

inspeccionar().catch((error: Error) => { console.error(error.message); process.exitCode = 1; });
