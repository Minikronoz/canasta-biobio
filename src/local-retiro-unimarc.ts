import type { Page } from "playwright";

export async function leerLocalRetiro(pagina: Page) {
  const modos = pagina.locator("p:visible").filter({ hasText: /^Retiro en tienda$/i });
  return modos.evaluateAll(nodos => {
    for (const modo of nodos) {
      const fila = modo.closest("div:has(svg#DropDownCloseV2)");
      const detalle = fila?.nextElementSibling;
      const nombre = detalle?.querySelector("p")?.innerText.trim();
      if (nombre && /^Unimarc\s/i.test(nombre) && detalle?.getClientRects().length) return nombre;
    }
    return null;
  });
}

export async function esperarRetiro(pagina: Page, local: string, timeout: number, categoria?: string) {
  // Playwright vuelve a evaluar esta condición en el documento nuevo tras una navegación.
  const resultado = await pagina.waitForFunction(({ local, categoria }) => {
    if (categoria && location.href !== categoria) return false;
    for (const modo of document.querySelectorAll("p")) {
      if (modo.innerText.trim() !== "Retiro en tienda" || !modo.getClientRects().length) continue;
      const fila = modo.closest("div:has(svg#DropDownCloseV2)");
      const detalle = fila?.nextElementSibling;
      if (!detalle?.getClientRects().length || detalle.querySelector("p")?.innerText.trim() !== local) continue;
      if (!categoria) return true;
      if (document.querySelectorAll('section[id^="shelf__vertical--"]').length === 50)
        return document.documentElement.outerHTML;
    }
    return false;
  }, { local, categoria }, { timeout, polling: 250 });
  try {
    return categoria ? await resultado.jsonValue() : true;
  } finally {
    await resultado.dispose();
  }
}

