# Canasta Biobío

¿Cuánto cuesta la misma lista en cinco supermercados? Canasta Biobío compara precios web en pesos chilenos de **Jumbo, Santa Isabel, Unimarc, aCuenta y Alvi**. Permite ver el historial de un producto, calcular el ahorro por cambiar de marca y comparar compras al por mayor.

[Probar la aplicación](https://canasta-biobio.onrender.com/) · [Comparar arroz](https://canasta-biobio.onrender.com/?catalogo=1&buscar=arroz) · [Ranking por categoría](https://canasta-biobio.onrender.com/ranking.html) · [Canasta de 15 básicos](https://canasta-biobio.onrender.com/referencia.html?canasta=universal)

![Búsqueda de arroz con categorías laterales, precio por kilo y diferencias entre tiendas](docs/catalogo.png)

> Comparador independiente de consulta. No procesa pedidos ni pagos. Los precios publicados en la web pueden variar en tu sucursal. Comprueba la fecha y la disponibilidad en la tienda antes de comprar.

## Cómo comparar una compra

1. **Busca un producto.** Escribe `Arr`, elige una sugerencia y filtra por categoría, tienda, marca o formato. Usa el precio por kilo o litro cuando los envases tengan tamaños distintos.
2. **Revisa el precio.** Abre **Comparar** o **Ver detalle** para consultar las tiendas, la fecha y el historial. El detector de ofertas contrasta el precio con lecturas anteriores. Una diferencia entre tiendas y una bajada histórica son medidas distintas.
3. **Arma una lista.** Agrega artículos, ajusta cantidades con **+** y **−** y abre **Mis listas**. Puedes guardar listas recurrentes y revisar alternativas de otras marcas con formato equivalente. Las tiendas con productos faltantes muestran subtotales y quedan fuera de la recomendación de menor total completo.
4. **Guarda favoritos.** El corazón permite seguir un producto y ver avisos de bajadas dentro de la web. Las listas y los favoritos se guardan en el navegador de cada dispositivo.

| Herramienta | Qué permite consultar |
| --- | --- |
| [Inicio](https://canasta-biobio.onrender.com/) | Bajadas de precio y mayores diferencias entre tiendas, con filtros en **Ver más**. |
| [Tiendas](https://canasta-biobio.onrender.com/sucursales.html) | Cobertura y fecha de las lecturas web de cada cadena. |
| [Ranking](https://canasta-biobio.onrender.com/ranking.html) | Comparación por categoría sobre una selección común de productos. El resultado depende de las tiendas elegidas. |
| [Informe](https://canasta-biobio.onrender.com/referencia.html?canasta=universal) | Variaciones por tienda y producto entre dos fechas. Solo calcula el total cuando hay 15 precios del día elegido. |
| [Compras al por mayor](https://canasta-biobio.onrender.com/mayorista) | Tramos por cantidad de Alvi, precio por unidad de medida y ahorro adicional por volumen. El catálogo general conserva el precio regular. |

<img src="docs/movil.png" alt="Portada en un celular" width="245"> <img src="docs/informe.png" alt="Informe de la canasta de básicos y cobertura por supermercado" width="635">

Las capturas muestran la web pública el 17 de diciembre de 2026. Los importes y la cobertura cambian con cada actualización.

## De dónde salen los datos

[El plan de importación](src/turnos.ts) recorre **120 rutas web**. Un mismo producto puede aparecer en varios pasillos, así que sumar sus recuentos puede inflar el total. Las lecturas históricas de retiro se conservan por separado. Líder y Tottus son experimentales y están fuera del catálogo automático.

| Cadena | Rutas | Importador |
| --- | ---: | --- |
| Jumbo | 31 | [Jumbo y Santa Isabel](src/importar-despensa.ts) |
| Santa Isabel | 32 | [Jumbo y Santa Isabel](src/importar-despensa.ts) |
| Unimarc | 17 | [Unimarc](src/importar-unimarc.ts) |
| aCuenta | 22 | [aCuenta](src/importar-web.ts) |
| Alvi | 18 | [Alvi](src/importar-alvi.ts) |

- **Identidad.** Una ficha se identifica por cadena y URL. El [emparejamiento](src/emparejar.ts) compara marca, variedad y formato entre cadenas. Las coincidencias dudosas pueden quedar separadas. El propietario puede revisar posibles duplicados de una misma tienda y revertir una agrupación.
- **Historial.** El [guardado](src/guardar-despensa.ts) mantiene una observación por producto, alcance, sucursal y día de Santiago. Una segunda lectura sustituye el precio y la disponibilidad del día. Si el producto no reaparece, conserva la lectura anterior. Un artículo agotado no equivale a un precio de cero pesos.
- **Vigencia.** El catálogo puede mostrar el último precio disponible con su fecha. Compras al por mayor usa la lectura de ayer cuando no hay ofertas por volumen de hoy. El informe de básicos exige coincidencia de fecha.

## Arquitectura

```mermaid
flowchart LR
  A[GitHub Actions] --> B[Importadores TypeScript]
  B --> C[(MongoDB Atlas)]
  C --> D[API Express en Render]
  D --> E[Catálogo e informes]
  E --> F[Listas y favoritos locales]
  G[Monitor privado] --> D
  D --> H[(Revisiones de duplicados)]
  H --> D
```

Los importadores usan Playwright y Cheerio. El [servidor](src/server.ts) prepara el catálogo en memoria y lo renueva en segundo plano. Aplica filtros y orden antes de paginar. La interfaz usa JavaScript y Chart.js. La aplicación se puede instalar desde HTTPS o localhost. Sin conexión muestra una página de ayuda.

## Ejecutar en local

Usa Node.js 22.18 o posterior de la serie 22 y npm. Para compilar y ejecutar las pruebas automatizadas puedes empezar sin credenciales de Atlas.

```sh
git clone https://github.com/Minikronoz/canasta-biobio.git
cd canasta-biobio
npm ci
npm test
```

Para consultar precios necesitas una base MongoDB con datos. Configura `MONGODB_URI` en un archivo privado `.env` en la raíz y autoriza la IP del equipo en Atlas. El [control de perfiles](src/permisos.ts) exige en local el usuario `canasta_local` con el rol `readWrite` limitado a `canasta_biobio`. Usa una base de desarrollo propia. Nunca publiques la conexión.

```sh
npm run db:init
npm start
```

Abre [localhost:3000](http://localhost:3000). El comando `db:init` prepara los índices, sin descargar productos. `npm test` ya compila la aplicación. Si editas el código, usa `npm run dev` o vuelve a ejecutar `npm run build` antes de iniciar.

| Comando | Uso |
| --- | --- |
| `npm run check` | Comprobar tipos sin generar archivos. |
| `npm run db:auditar` | Consultar los registros de la base configurada. |
| `node pruebas/interfaz-local.mjs` | Probar la interfaz móvil con Chrome y el servidor local en ejecución. |
| `npm run monitor -- --verificar` | Comprobar la protección del monitor local con Chrome. |

### Comprobar los importadores sin guardar precios

Con Google Chrome instalado, ejecuta las mismas pruebas iniciales que usa el flujo de precios.

```sh
node --import tsx src/importar-despensa.ts --jumbo-web --prueba
node --import tsx src/importar-despensa.ts --santaisabel-web --prueba
npm run unimarc:importar -- --prueba
npm run web:probar -- acuenta
node --import tsx src/importar-alvi.ts --prueba
```

Para reproducir una importación completa revisa el paso **Actualizar historial en Atlas** del [flujo de precios](.github/workflows/precios.yml). Los comandos de ese paso escriben en la base configurada.

<details>
<summary>Muestras locales y pruebas de Líder y Tottus</summary>

Para agregar fichas de prueba a la vista local, genera muestras en `.muestras/` y arranca el servidor compilado desde PowerShell.

```powershell
npm run web:probar -- acuenta --muestra --todas
npm run unimarc:importar -- --categoria=limpieza --muestra
$env:MUESTRA_LOCAL="1"
$env:PORT="4173"
npm start
```

La [vista previa](http://127.0.0.1:4173/) combina muestras y datos de Atlas. Render ignora este modo. Para revisar una ficha HTML guardada localmente puedes usar `npm run web:probar -- lider --html=ficha.html` o cambiar el origen por `tottus`.

Para Líder y Tottus, ejecuta `npm run catalogo:local -- lider AAAA-MM-DD` o sustituye `lider` por `tottus`. Usa la fecha de captura de Chile. El comando prepara una carpeta privada en `.muestras/capturas`. Coloca las páginas HTML guardadas allí y repite el comando. Revisa `revision.json` antes de usar el comando de confirmación que aparece en la terminal. Los precios se guardan como web y pueden actualizar el mismo producto del día indicado. La captura local no forma parte de la ejecución diaria.

</details>

## Actualizaciones y recuperación

[Ver ejecuciones de precios](https://github.com/Minikronoz/canasta-biobio/actions/workflows/precios.yml) · [Ver controles de la aplicación](https://github.com/Minikronoz/canasta-biobio/actions/workflows/controles.yml)

| Turno | Inicio previsto | Primer respaldo | Segundo respaldo |
| --- | ---: | ---: | ---: |
| Mañana | 09:07 | 09:46 | 11:16 |
| Tarde | 17:07 | 17:46 | 19:16 |

El [flujo de botillerías](.github/workflows/botillerias.yml) utiliza los mismos horarios. Las cargas de respaldo solo escriben si falta el turno. Las ejecuciones manuales se distinguen de las automáticas.

Los horarios usan `America/Santiago`. GitHub Actions puede retrasar tanto los turnos como sus respaldos. En el repositorio se habilitan las cargas programadas con la variable `PRECIOS_DIARIOS=true`. El flujo usa secretos de Actions para la conexión a MongoDB y el acceso temporal a Atlas. Los controles por cambios de código no guardan precios.

Cada categoría verificada deja una marca en `cargas_verificadas` por fecha, turno, tienda y ruta. El [planificador](src/planificar.ts) omite las combinaciones ya verificadas. Si una categoría falla, el flujo puede reintentarla. Un bloqueo de acceso detiene esa tienda. Un respaldo puede terminar correctamente sin importar nada si ya estaba todo cubierto.

El monitor avisa de inicios fuera del margen de 30 minutos y muestra las categorías pendientes tras 45 minutos. Para evaluar la cobertura distingue los artículos trasladados a otro pasillo de los que dejaron de aparecer. Una caída del 15 % o más, tras considerar los traslados, genera una alerta.

### API pública de consulta

| Ruta | Resultado |
| --- | --- |
| [`/api/catalogo?buscar=arroz`](https://canasta-biobio.onrender.com/api/catalogo?buscar=arroz) | Productos, precios y filtros. |
| `/api/historial/:origen/:id` | Serie diaria de una ficha. |
| `/api/referencia` · `/api/ranking` · `/api/mayorista` | Datos del informe, ranking y compras por volumen. |
| [`/api/estado`](https://canasta-biobio.onrender.com/api/estado) | Disponibilidad del servidor. |
| [`/api/estado/precios`](https://canasta-biobio.onrender.com/api/estado/precios) | Control global de precios de hoy o ayer. No garantiza que las cinco tiendas hayan completado el turno. |

## Monitor privado y seguridad

El [monitor del propietario](https://canasta-biobio.onrender.com/monitor/) requiere contraseña y un código temporal del autenticador. La sesión dura 15 minutos. Para abrirlo desde el celular basta con que estén disponibles Render y Atlas.

- **Acceso a datos.** Render conserva solo lectura en `canasta_biobio`. Su permiso de escritura se limita a la base separada `canasta_revisiones`. Las decisiones sobre duplicados se conservan en la colección `duplicados`.
- **Revisión.** Comprueba la variedad, el formato y el número de unidades antes de aprobar. Puedes rechazar una coincidencia o devolverla a pendientes. Las agrupaciones aprobadas cambian la presentación del catálogo sin eliminar las fichas originales.
- **Vista previa local.** Ejecuta `npm run monitor` para revisar las cargas o `npm run monitor -- --duplicados` para abrir la revisión. Las decisiones locales se guardan en el equipo y no se sincronizan con el panel publicado. Cierra la pestaña para terminar la sesión local.

<details>
<summary>Configuración del propietario</summary>

Desde el PC del propietario con acceso local a Atlas, ejecuta `npm run monitor:vincular`. Escanea el QR con tu autenticador, elige una contraseña única de 15 a 128 caracteres y confirma con un código de la entrada «Monitor personal». El alta se hace en una ventana local sin conexión web. Solo se reemplaza el acceso anterior cuando se valida el formulario y se guarda la configuración cifrada. No compartas el QR ni guardes capturas.

Para sustituir ambos factores usa `npm run monitor:vincular -- --renovar`. Para revocar el acceso usa `npm run monitor:vincular -- --revocar`. La semilla se cifra con AES-256-GCM y una clave derivada con PBKDF2-SHA256, sal aleatoria y 600 000 iteraciones. Las sesiones, el límite de intentos y el control de reutilización se mantienen en memoria en una sola instancia. Un reinicio cierra las sesiones y restablece estos controles.

</details>

[Prácticas de seguridad y manejo de capturas](SECURITY.md)
