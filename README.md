# Canasta Biobío

Compara una lista de compras en pesos chilenos. El catálogo agrupa productos por marca y nombre, permite elegir tiendas y muestra si falta algún artículo antes de recomendar un total.

[Demo pública](https://canasta-biobio.onrender.com/) · [Informe de 15 básicos](https://canasta-biobio.onrender.com/referencia.html) · [Ejecuciones de precios](https://github.com/Minikronoz/canasta-biobio/actions)

Las capturas corresponden a la vista previa con muestras locales. La demo pública refleja lo desplegado desde `main`.

![Catálogo con comparador de precios y filtros](docs/catalogo.png)

## Recorrido de la demo

1. Escribe **Arr** y selecciona **Arroz** con un toque o con las flechas y Enter. Pulsa Escape para cerrar las sugerencias. Busca **arroz** y elige una marca sugerida. Selecciona dos tiendas en **Filtros y tiendas** y ordena por **Mayor diferencia de precio**.
2. Abre **Ver ofertas** para consultar origen, stock y fecha. Añade artículos a **Mi canasta** y cambia las cantidades. Solo los totales completos participan en la comparación.
3. Marca un corazón. Al volver a consultar el catálogo, **Favoritos** avisa si el mínimo entre todas las tiendas bajó desde el guardado. Se admiten 100 favoritos por navegador. Los avisos aparecen dentro de la web.
4. En **Canasta de básicos**, selecciona dos fechas y una tienda. Filtra subidas o bajadas y ordena por magnitud en CLP.

<img src="docs/movil.png" alt="Catálogo a 390 píxeles" width="275"> <img src="docs/informe.png" alt="Informe de los 15 básicos por fecha y tienda" width="610">

## Cobertura

| Origen | Alcance | Validación |
| --- | --- | --- |
| Jumbo y Santa Isabel | Web | Precios generales publicados por cada cadena. El historial de retiro se conserva por separado y se excluye de las comparaciones. |
| Unimarc | Web general | Tarjetas estabilizadas y disponibilidad visible |
| aCuenta | Web general | 669 artículos de despensa en 14 páginas el 12 de diciembre de 2026. Marca por coincidencia del final del nombre con las marcas publicadas |
| Líder y Tottus | Experimentales | Verificación humana durante la prueba. Lector JSON-LD probado con datos sintéticos. Sin precios reales validados |

La prueba inicial incluyó una página de cada categoría nueva por cada una de las tres tiendas originales. En Jumbo y Santa Isabel, lácteos cubre leches y congelados cubre verduras congeladas. Carnes puede incluir pescados y bebidas puede incluir licores según la categoría de origen. Los precios web no garantizan disponibilidad en Biobío. Un mismo artículo puede quedar separado si las tiendas usan nombres distintos.

## Arquitectura

```mermaid
flowchart LR
  A[GitHub Actions] --> B[Playwright y Cheerio]
  B --> C[(MongoDB Atlas)]
  C --> D[API Express en Render]
  D --> E[Catálogo, canasta y Chart.js]
  E --> F[Almacenamiento local del navegador]
```

Los importadores usan TypeScript y validan los datos antes de escribir en una transacción. La web usa credenciales de lectura. Cada observación guarda la fecha, el producto, el alcance, la categoría y la ejecución. Cada combinación de producto, alcance, sucursal y día de Santiago tiene una sola entrada nueva. Una nueva lectura del día sustituye el precio y la disponibilidad. Los gráficos omiten días cuya última lectura no tiene precio o stock. Las capturas antiguas se agrupan al consultar, sin borrar los originales. Las observaciones anteriores sin categoría se consideran despensa.

El servidor conserva el catálogo agrupado durante cinco minutos. La búsqueda, los filtros y el orden se aplican antes de devolver 24 filas. La lista y los favoritos recuperan las ofertas completas por identificador, incluso al cambiar de página. La instalación como PWA requiere HTTPS o localhost. Sin conexión se muestra una página de ayuda para evitar presentar precios antiguos como vigentes.

## Ejecutar en local

Usa Node.js 22.18 o superior de la serie 22, npm y una cuenta de lectura sobre la base `canasta_biobio` con su IP permitida en Atlas. Crea un archivo local `.env` con `MONGODB_URI`. Chrome es necesario para los importadores.

```sh
npm ci
npm test
npm start
```

Abre [localhost:3000](http://localhost:3000). Para desarrollo con recarga usa `npm run dev`. Las pruebas compilan el servidor y comprueban agrupación, paginación, filtros, rutas y rechazo de ofertas inválidas sin consultar Atlas.

### Muestras sin escritura en MongoDB

```sh
npm run web:probar -- acuenta --muestra --todas
npm run jumbo:importar -- --hualpen --categoria=lacteos --muestra
npm run santaisabel:importar -- --categoria=carnes --muestra
npm run unimarc:importar -- --categoria=limpieza --muestra
```

Categorías disponibles en los tres importadores originales: `despensa`, `lacteos`, `carnes`, `bebidas`, `limpieza` y `congelados`. Conserva el argumento `--muestra` para generar archivos en `.muestras/` sin modificar Atlas. Para revisar fichas públicas guardadas en HTML, usa `npm run web:probar -- lider --html=ficha.html` o cambia el origen por `tottus`. Solo se aceptan productos del dominio correspondiente con precio CLP positivo y disponibilidad explícita.

Inicia la vista previa desde PowerShell después de generar las muestras y compilar.

```powershell
$env:MUESTRA_LOCAL="1"
$env:PORT="4173"
npm start
```

El comando de producción para aCuenta es `node --env-file=.env --import tsx src/importar-web.ts acuenta --guardar`. Requiere permisos de escritura y de creación del índice diario en Atlas.

La [vista previa](http://127.0.0.1:4173/) combina Atlas con las muestras. Los archivos locales están excluidos de Git y el servidor de Render ignora este modo.

## Operación

- `/api/catalogo?buscar=arroz&orden=menor&pagina=1` devuelve resultados, marcas y formatos.
- `/api/estado` comprueba el servidor. `/api/estado/precios` responde 503 si Atlas falla o no hay ningún precio disponible de las fechas de hoy o ayer en Chile. Es un control global. Para revisar cada tienda consulta sus registros de importación.
- `/api/referencia` alimenta el informe y `/api/historial/:origen/:id` las series por producto.
- GitHub Actions actualiza los precios web de Jumbo, Santa Isabel, Unimarc, aCuenta y Alvi a las 09:00 y 17:00 de Chile continental (`America/Santiago`). La segunda ejecución automática empieza el 17 de diciembre de 2026. El monitor distingue los turnos automáticos de las cargas manuales y marca inicios fuera de la ventana de 30 minutos.
- El índice único de Atlas mantiene una observación por producto, alcance, sucursal y día chileno. Si vuelve a aparecer, se actualizan precio y disponibilidad. Si falta en la segunda carga, se conserva su lectura previa. Los reintentos se limitan a las categorías afectadas.

## Capturas locales de Despensa

Para Líder y Tottus, ejecuta `npm run catalogo:local -- lider AAAA-MM-DD` o sustituye `lider` por `tottus`. Usa la fecha de captura de Chile. El comando prepara una carpeta privada en `.muestras/capturas`. Coloca las páginas HTML guardadas allí y repite el comando. Revisa `revision.json` antes de usar el comando de confirmación que aparece en la terminal. Los precios se guardan como web y pueden actualizar el mismo producto del día indicado. La captura local no forma parte de la ejecución diaria.

[Prácticas de seguridad y manejo de capturas](SECURITY.md)

## Monitor local de importaciones

Con Chrome instalado y la conexión local de Atlas configurada en el archivo privado `.env`, ejecuta `npm run monitor`. Se abre una ventana temporal de Chrome. Cierra la pestaña al terminar para invalidar la sesión y apagar el monitor. La credencial se crea en memoria en cada inicio y solo se usa en el origen local. El monitor consulta Atlas y la API pública de GitHub en modo lectura. El acceso local funciona independientemente de la vinculación móvil.

Para verificar los controles locales con Chrome sin abrir la ventana, ejecuta `npm run monitor -- --verificar` con el monitor cerrado.

## Monitor privado desde cualquier navegador

Desde el PC del propietario con acceso local a Atlas, ejecuta `npm run monitor:vincular`. Escanea el QR con tu autenticador, elige una contraseña única de 15 a 128 caracteres y confirma con un código de la entrada «Monitor personal». El alta se hace en una ventana local sin conexión web. Solo se reemplaza el acceso anterior cuando se valida el formulario y se guarda la configuración cifrada. No compartas el QR ni guardes capturas.

Abre [el monitor](https://canasta-biobio.onrender.com/monitor/) en tu navegador habitual con la contraseña y un código nuevo. Cada sesión dura 15 minutos. Para entrar en otro dispositivo espera al siguiente código. Cerrar sesión solo afecta al navegador actual. El PC puede estar apagado.

Para sustituir ambos factores usa `npm run monitor:vincular -- --renovar`. Para revocar el acceso usa `npm run monitor:vincular -- --revocar`. Render solo lee Atlas. La semilla se cifra con AES-256-GCM y una clave derivada con PBKDF2-SHA256, sal aleatoria y 600 000 iteraciones. Las sesiones, el límite de intentos y el control de reutilización se mantienen en memoria en una sola instancia. Un reinicio cierra las sesiones y restablece estos controles.

### Catálogo y compras al por mayor

Las dos cargas web recorren 120 rutas de categoría en cinco cadenas. Los pasillos pueden compartir productos. Cuenta las fichas únicas por cadena y día, no sumes los totales de cada pasillo.

En [Compras al por mayor](https://canasta-biobio.onrender.com/mayorista) se usan solo fichas disponibles de Alvi observadas en el día chileno con un descuento por cantidad. El catálogo general conserva el precio regular. El cálculo mensual distingue el ahorro por ser socio del ahorro adicional por cantidad. La selección se guarda en el navegador y se vuelve a cotizar al abrirla. Si el formato es ambiguo se muestra el costo por envase.

El servidor prepara el catálogo en bloques de productos antes de aceptar tráfico en Render y lo renueva en segundo plano. La ruta /api/mayorista entrega páginas de 24 fichas. Para probar los filtros y la persistencia con la aplicación local encendida, ejecuta `node pruebas/interfaz-local.mjs`.
