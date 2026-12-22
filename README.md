# Atlantida Cafe

Web de la carta de Atlantida Cafe (atlantidacafe.es, GitHub Pages) y app de comandas para los camareros.
HTML, CSS y JavaScript sin dependencias ni paso de compilación: se edita y se sube.

| Parte | Dónde | Qué hace |
|---|---|---|
| Carta y pedidos de clientes | `index.html`, `style.css`, `app.js`, `ilustraciones.js` | La carta se lee de un Google Sheet; el cliente pide desde su mesa (QR) y el pedido llega a Telegram. |
| App de camareros | `comandas/` | PWA privada con PIN. Ver [`comandas/README.md`](comandas/README.md). |
| Backend | `orders-backend/Code.gs` | Google Apps Script: recibe pedidos y comandas y avisa por Telegram. |

## La carta (Google Sheet)

La web lee dos pestañas de un Sheet **publicado en la web** (ID `2PACX…` en `DEFAULT_SPREADSHEET_ID`, arriba de `app.js`).

**Pestaña de la carta** (`gid=1419609544`). Cabeceras de la fila 1:

| Columna | Uso |
|---|---|
| `producto`, `precio`, `categoria` | Nombre, precio (admite coma) y categoría. |
| `descripcion` | Opcional; se muestra bajo el nombre. |
| `Personalizable` | `Refrescos` (u otra categoría) para que la copa pregunte con qué; `cafe` para el selector de café. |
| `Disponible` | Vacío = disponible; `no`, `false` o `0` = agotado (se ve tachado). La app de camareros escribe aquí. |
| `id` | Identificador único (`p001`…). La app de camareros lo necesita. |

Los productos nuevos aparecen solos. Una categoría cuyo nombre empieza por `_` (por ejemplo `_Bubble`, con los sabores del bubble tea) es un extra: no sale en la carta ni en las búsquedas, solo como opción al pedir y en la pestaña *Agotados* de la app. No se usan fotos: cada producto lleva un dibujo según su categoría y nombre.

**Pestaña `Config`** (`gid=331338235`), columnas `Clave` y `Valor`:

| Clave | Valor |
|---|---|
| `instagram_url`, `google_maps_url`, `reviews_url` | Enlaces de la portada y del pie. |
| `horario_lunes` … `horario_domingo` | `16:00-00:00`, `16:00-02:00` (puede cruzar la medianoche) o `cerrado`. |
| `pedidos_activos` | `FALSE` oculta los botones de pedir (modo solo barra). |
| `mensaje_solo_barra` | Texto del aviso. Por defecto: «Hoy solo servicio en barra». |

Sin pestaña `Config`, la web usa los valores por defecto de `app.js`. Si defines `horario_*`, mandan sobre los de `app.js`.

**Domingos de diciembre:** el bar abre (16:00 a 00:00) y el horario muestra «Abierto todos los domingos de diciembre». Está en `DOMINGO_DICIEMBRE` de `app.js`; el 1 de enero vuelve a figurar cerrado solo. Si `horario_domingo` está en `Config`, manda el Sheet.

## Cómo está organizada la web

- **Bloques de la portada:** `MACROS` en `app.js` agrupa categorías del Sheet (por ejemplo «Copas» = Ron, Whisky, Ginebra, Vodka, Licores). Una categoría nueva que no esté ahí aparece sola en «Otros».
- **Crepes, gofres y tortitas:** productos de la categoría `Dulces` llamados `Crepe`, `Gofre` y `Tortitas`; al pedirlos se elige salsa, topping y nata. Las listas están en `SALSAS` y `TOPPINGS` de `app.js` y de `comandas/config.js`.
- **Navegación:** por `#hash` (`#cervezas`, `#copas`…), así funciona el botón atrás.
- **Estado abierto/cerrado:** `checkOpenStatus()` en `app.js`; la luz y el horario se refrescan cada minuto.
- **Dibujos:** `ilustraciones.js` elige un SVG por categoría y nombre (botella por marca, lata, vaso, taza…). Para ajustar una marca, edita las tablas `BR` (alcohol), `RF` (refrescos) o `BB` (cervezas).
- **Pedidos:** `submitOrder()` envía a Apps Script con token, reintento y aviso de pedido pendiente si falla. `?mesa=N` (QR de cada mesa) fija la mesa.
- **Sin conexión:** la última carta y la configuración se guardan en el móvil (`carta_cache`, `config_cache`).

## Probar en local

```bash
python3 -m http.server 8000
```

Abre `http://localhost:8000`. Los pedidos reales llegan al grupo de Telegram del bar, así que avisa antes de probar con el botón de enviar.

## Publicar

Un push a `main` publica la web al instante (GitHub Pages, dominio en `CNAME`). Para el backend, pega `orders-backend/Code.gs` en Apps Script y publica una **nueva versión** de la implementación existente, sin crear una nueva (la URL no debe cambiar).
