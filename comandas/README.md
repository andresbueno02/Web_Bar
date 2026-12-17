# Marchando · app de comandas (PWA)

App privada para el equipo de Atlantida Cafe. Se abre en `https://atlantidacafe.es/comandas/` y se instala en el móvil
(iPhone: Compartir → «Añadir a pantalla de inicio»; Android: menú → «Instalar app»).

## Qué hace
- **Comandas**: eliges mesa (0-21 y Barra), añades productos (con las mismas opciones que la web: tipo de café,
  descafeinado, sin lactosa, azúcar, refresco de las copas), notas por línea y envías. Llega al grupo de Telegram de la
  barra con el botón «Marcar como hecho».
- **Estado compartido** entre móviles (se actualiza cada 8 s): mesa libre / en barra / lista / servida. Cuando la
  barra pulsa «Marcar como hecho» en Telegram, la mesa aparece como **Lista** en todos los móviles.
- **Agotados**: pestaña *Agotados* (o pulsación larga sobre un producto en la mesa). Escribe `no` en la columna
  `Disponible` de la hoja de carta, así que la web de clientes lo refleja también (la hoja publicada puede tardar unos
  minutos en actualizarse). Reponer deja la celda vacía.
- **Añadir productos**: pestaña *Añadir* (nombre, precio, categoría y si se sirve con refresco). La categoría es un
  desplegable con las que ya existen en la hoja (así no se duplican por una mayúscula o una tilde) y una opción
  «Nueva categoría…» para crear otra. Escribe una fila nueva en la hoja de la carta con el siguiente `id`; en la web
  de clientes sale en unos minutos, cuando la hoja publicada se actualiza (en este móvil sale al instante). No se puede
  editar ni borrar desde la app: eso se hace en el Sheet.
- **Almacén**: pestaña *Almacén* con lo que hay dentro para saber qué reponer. «Añadir producto» pide nombre, cantidad
  inicial y unidad (Cajas, Unidades u otra escrita). Cada fila tiene − / + (de 1 en 1); tocando el número se escribe una
  cantidad exacta o se borra el producto. La cantidad nunca baja de 0. Es compartido entre móviles (viaja en `state`) y
  vive en la pestaña «Almacen» de la hoja privada de comandas, que se crea sola. Los − / + mandan un cambio (+1/−1), no el
  total, así que dos móviles tocando a la vez no se pisan. Necesita conexión (no hay cola sin red como en las comandas).
- **Sin conexión**: las comandas se guardan en el móvil y se reenvían solas al volver la red. Cada comanda lleva un id
  único, así que un reintento nunca la duplica.

## Puesta en marcha (una vez)
1. En el proyecto de Apps Script, pega el `orders-backend/Code.gs` actualizado.
2. *Configuración del proyecto → Propiedades del script*, añade:
   - `STAFF_PIN`: el PIN común del equipo (4-6 cifras).
   - `CARTA_SHEET_ID`: el ID del Google Sheet **editable** de la carta (el de su URL `.../d/<ID>/edit`; no el `2PACX…`).
   Las que ya existen (`BOT_TOKEN`, `CHAT_ID`, `ORDERS_TOKEN`) se quedan igual.
3. En el editor, elige la función `probarConfiguracion` y pulsa *Ejecutar*. Google pide **autorizar** el acceso a Hojas de
   cálculo: acepta. Al terminar, el registro debe decir «TODO OK».
4. *Implementar → Gestionar implementaciones → editar (lápiz) → Versión: Nueva versión → Implementar*. La URL no cambia.
4. En el primer uso el script crea solo una hoja privada «Atlantida - comandas (privado, no publicar)» en tu Drive
   (su id queda en la propiedad `COMANDAS_SHEET_ID`). No la publiques.
5. Cambia los nombres de `CAMAREROS` en `config.js`.
6. Para que la barra vea el estado «Lista», el webhook de Telegram ya apunta al mismo Web App; no hay que tocar nada.

## Archivos
- `index.html`, `comandas.css`, `comandas.js`, `config.js`: la app.
- `sw.js`: service worker (abre la app sin red). Sube `VERSION` si cambias archivos de la app.
- `manifest.webmanifest`, `fonts/`: instalación y tipografías locales (funcionan sin red).

## Seguridad
- El PIN solo existe en las propiedades del script. Cada petición lo envía por HTTPS y el servidor lo valida; tras 30
  fallos seguidos se bloquea 10 minutos.
- El móvil recuerda el PIN para no pedirlo en cada servicio; «Cuenta → Salir» lo borra.
- Los pedidos de clientes de la web siguen usando `ORDERS_TOKEN`, sin cambios.

## Pruebas en local
`python3 -m http.server` en la raíz del repo y abre `http://localhost:8000/comandas/?api=<URL de prueba>&csv=<csv local>`
(los parámetros `api` y `csv` solo funcionan en `localhost`).
