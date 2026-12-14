"""Control opcional de la primera página. Python con pydoll-python==3.0.1.
Ejecutar desde el repositorio con python pruebas/comparar-navegadores.py.
Solo compara las fichas públicas, sin credenciales ni acceso a MongoDB.
"""
import asyncio
import json
import subprocess
from time import perf_counter
from pydoll import Chrome
from pydoll.browser.options import ChromiumOptions

URL = "https://www.acuenta.cl/ca/bebidas-aguas-y-jugos/02"
LECTURA = """Array.from(document.querySelectorAll('a.containerCard'),
  e => [e.pathname, e.querySelector('.base__price')?.textContent.trim()]).sort()"""

async def main():
    opciones = ChromiumOptions()
    opciones.add_argument("--headless=new")
    inicio = perf_counter()
    async with Chrome(options=opciones) as browser:
        tab = await browser.start()
        await tab.go_to(URL)
        await tab.query("a.containerCard .base__price", timeout=20)
        result = await tab.execute_script(LECTURA, return_by_value=True)
        items = result["result"]["result"]["value"]
        print("Pydoll", len(items), round(perf_counter()-inicio, 2), "s")
    script = """
    const {chromium}=require("playwright");
    (async()=>{
      const inicio=Date.now();
      const b=await chromium.launch({channel:"chrome"});
      try {
        const p=await b.newPage();
        await p.goto(process.argv[1]);
        await p.locator('a.containerCard .base__price').first().waitFor();
        const items=await p.evaluate(process.argv[2]);
        console.log(JSON.stringify({items,segundos:(Date.now()-inicio)/1000}));
      } finally { await b.close(); }
    })();
    """
    datos = json.loads(subprocess.check_output(["node", "-e", script, URL, LECTURA],timeout=75))
    print("Playwright", len(datos["items"]), datos["segundos"], "s")
    if len(items)!=50 or len(dict(items))!=50 or any(not p for _,p in items) or items!=datos["items"]:
        raise SystemExit("Revisar diferencias de precio, selección o carga de las tarjetas.")
    print("Coinciden las 50 rutas y sus precios.")

if __name__ == "__main__":
    asyncio.run(main())
