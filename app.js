/**
 * Atlantida Cafe - Carta digital y pedidos por QR
 * La carta se lee de Google Sheets; los pedidos salen por Apps Script hacia Telegram.
 */

// --- CONFIGURATION ---
// Reemplaza este ID por el tuyo en producción.
// Este ID corresponde a la hoja de cálculo publicada provista por el usuario.
const DEFAULT_SPREADSHEET_ID = '2PACX-1vQPBbB2NcLAQVaa1IN6uEpJtZgAhQ9a6vFoTV-x5mt4C-9ZXBhUAt-_N9YPjT9AbIrLP-atxAIAxcvG'; 
let SPREADSHEET_ID = DEFAULT_SPREADSHEET_ID;

// --- STATE MANAGEMENT ---
let menuData = [];
let searchTerm = '';
let route = 'inicio';   // 'inicio' o el id de un bloque de categoría (#cafes, #cervezas...)
let activeSub = 0;      // pestaña de subcategoría abierta dentro de un bloque
let lastFocusedBeforeCart = null;

// --- PEDIDOS (CARRITO -> TELEGRAM) ---
// URL del Web App de Google Apps Script que recibe el pedido y lo publica en el grupo de Telegram.
// Reemplaza este valor por la URL de despliegue de tu propio Apps Script.
const ORDERS_ENDPOINT = 'https://script.google.com/macros/s/AKfycbxKaLgBCakT02IikBb-sh6ZDzjiiVyijI3JOQ0kPOwZ1sEADUYvrDySGpns16PTK0ZL/exec';
// Token compartido para que Code.gs rechace peticiones que no vengan de esta web.
// Debe coincidir exactamente con la propiedad de script ORDERS_TOKEN en Apps Script.
const ORDERS_TOKEN = 'RhdeBnfjnCcsAa7KGCu-Gku1lnjvfD0P';
// Mismo límite que MAX_CANTIDAD en Code.gs, para no permitir en la UI algo que el backend rechazaría.
const MAX_CANTIDAD_LINEA = 20;
// Tiempo máximo de espera para peticiones de red antes de darlas por fallidas.
const FETCH_TIMEOUT_MS = 15000;
// Claves de localStorage para persistir el carrito en curso y un pedido que falló al enviarse.
const CART_STORAGE_KEY = 'wb_cart';
const PEDIDO_PENDIENTE_KEY = 'wb_pedido_pendiente';
const DEFAULT_ORDERS_DISABLED_MSG = 'Hoy solo servicio en barra';

let ordersEnabled = true;
let ordersDisabledMessage = DEFAULT_ORDERS_DISABLED_MSG;

let cart = []; // { key, name, price, quantity, opcion }
let pendingOptionItem = null; // producto en espera de elegir opción en el modal
let optionModalMode = 'select'; // 'select' (refrescos) | 'coffee' | 'infusion' | 'chai' (personalizar la bebida)
let pendingNeedsType = false;   // el café pide tipo; el capuchino, las infusiones y los chais no

const COFFEE_EXCLUDED_PRODUCTS = new Set([
  'cafe bombon',
  'colacao',
  'descafeinado de sobre'
]);
const BEBIDAS_CON_LECHE = new Set(['colacao', 'descafeinado de sobre']);
// Una categoría que empieza por «_» es un extra (p. ej. «_Bubble» con los sabores): no sale en la carta ni en las búsquedas
// Suplemento sobre el precio del té frío: normal 2,00 €, con gas 2,50 €, bubble tea 3,00 €
const TEFRIO_EXTRA = { gas: 0.5, bubble: 1 };
// Crepes, gofres y tortitas: una salsa, un topping y con o sin nata (mismas listas que en comandas/config.js)
const SALSAS = ['Nutella', 'Nocilla', 'Nocilla blanca', 'Chocolate blanco', 'Chocolate crunch', 'Kinder', 'Kit Kat', 'Lotus', 'Turrón', 'Dulce de leche', 'Toffee'];
const TOPPINGS = ['Lacasitos', 'Conguitos', 'Oreo', 'Turrón', 'Galletas Lotus', 'Virutas de chocolate', 'Fideos de chocolate', 'Fideos de colores'];
const DULCE_CON_OPCIONES = /^(crepe|gofre|tortita)s?\b/;
const esCategoriaOculta = cat => String(cat || '').charAt(0) === '_';
const COFFEE_TYPES_REGEX = /^(Solo|Cortado|Mitad|Sombra|Nube|Manchado)(?:,|$)/;

// --- CONFIGURATION LINKS (FALLBACK & SHEET DB) ---
// Estos enlaces se usarán por defecto si no se encuentra la pestaña "Config" en el Google Sheet
let configLinks = {
  instagram_url: 'https://www.instagram.com/atlantida_cafe?igsh=aHo5MzlpZmI1aWFu',
  google_maps_url: 'https://www.google.com/maps/place/Atlantida+Cafe/@36.6995757,-4.4504108,17z/data=!3m1!4b1!4m6!3m5!1s0xd72f77d5d9271d5:0x5455e785796eca9a!8m2!3d36.6995714!4d-4.4478359!16s%2Fg%2F11ckr5k1b8',
  reviews_url: 'https://www.google.com/search?q=Atlantida+Cafe+Rese%C3%B1as#lkt=LocalPoiReviews'
};


// --- CONFIGURACIÓN DE HORARIOS (OPENING HOURS) ---
// Configura aquí los horarios del bar en formato de 24h.
// 0: Domingo, 1: Lunes, 2: Martes, 3: Miércoles, 4: Jueves, 5: Viernes, 6: Sábado
// Si cruza la medianoche (ej. cierra a las 02:00), el algoritmo lo detecta automáticamente.
// Estos valores son el respaldo: si la pestaña "Config" del Google Sheet define
// claves "horario_lunes", "horario_martes"... (valor "16:00-00:00" o "cerrado"),
// los horarios se leen de ahí y estos se ignoran.
const openingHoursDefecto = {
  1: { open: '16:00', close: '00:00' }, // Lunes
  2: { open: '16:00', close: '00:00' }, // Martes
  3: { open: '16:00', close: '00:00' }, // Miércoles
  4: { open: '16:00', close: '00:00' }, // Jueves
  5: { open: '16:00', close: '02:00' }, // Viernes
  6: { open: '16:00', close: '02:00' }  // Sábado
  // Domingo cerrado salvo en diciembre (ver DOMINGO_DICIEMBRE); si el Sheet define horario_domingo, manda el Sheet
};
let openingHours = openingHoursDefecto;

// En diciembre los domingos se abre. Fuera de diciembre vuelve a figurar cerrado sin tocar nada.
const DOMINGO_DICIEMBRE = { open: '16:00', close: '00:00' };
const TEXTO_DOMINGO_DICIEMBRE = 'Abierto todos los domingos de diciembre';


// --- DOM ELEMENTS ---
const contentEl = document.getElementById('content');
const heroEl = document.getElementById('hero');
const searchInputEl = document.getElementById('search-input');
const errorContainer = document.getElementById('error-container');
const errorMessage = document.getElementById('error-message');
const btnRetry = document.getElementById('btn-retry');

// Carrito / Pedido DOM Elements
const ordersDisabledBanner = document.getElementById('orders-disabled-banner');
const ordersDisabledText = document.getElementById('orders-disabled-text');
const btnCart = document.getElementById('btn-cart');
const cartCountEl = document.getElementById('cart-count');
const cartOverlay = document.getElementById('cart-overlay');
const cartDrawer = document.getElementById('cart-drawer');
const btnCloseCart = document.getElementById('btn-close-cart');
const cartItemsEl = document.getElementById('cart-items');
const cartTotalRow = document.getElementById('cart-total-row');
const cartNotesEl = document.getElementById('cart-notes');
const mesaInput = document.getElementById('mesa-input');
const btnSubmitOrder = document.getElementById('btn-submit-order');
const cartFeedback = document.getElementById('cart-feedback');
const cartPendingBanner = document.getElementById('cart-pending-banner');

// Modal de opciones DOM Elements
const optionOverlay = document.getElementById('option-overlay');
const optionModal = document.getElementById('option-modal');
const optionModalTitle = document.getElementById('option-modal-title');
const optionModalSelect = document.getElementById('option-modal-select');
const coffeeOptionsEl = document.getElementById('coffee-options');
const coffeeDecafEl = document.getElementById('coffee-decaf');
const coffeeSweetenerEl = document.getElementById('coffee-sweetener');
const coffeeTypeEl = document.getElementById('coffee-type');
const coffeeMilkEl = document.getElementById('coffee-milk');
const milkLabel = document.getElementById('milk-label');
const rowType = document.getElementById('row-type');
const rowDecaf = document.getElementById('row-decaf');
const dulceOptionsEl = document.getElementById('dulce-options');
const dulceSalsaEl = document.getElementById('dulce-salsa');
const dulceToppingEl = document.getElementById('dulce-topping');
const dulceNataEl = document.getElementById('dulce-nata');
const dulceErrorEl = document.getElementById('dulce-error');
const tefrioOptionsEl = document.getElementById('tefrio-options');
const tefrioTipoEl = document.getElementById('tefrio-tipo');
const tefrioSaborEl = document.getElementById('tefrio-sabor');
const rowBubble = document.getElementById('row-bubble');
const tefrioErrorEl = document.getElementById('tefrio-error');
const optionModalError = document.getElementById('option-modal-error');
const optionModalCancel = document.getElementById('option-modal-cancel');
const optionModalConfirm = document.getElementById('option-modal-confirm');

// --- CACHÉ LOCAL (carga instantánea y modo offline) ---
// Guarda la última carta/config descargada para pintar al instante en la siguiente visita
function leerCache(clave) {
  try {
    const raw = localStorage.getItem(clave);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return parsed && parsed.data !== undefined ? parsed.data : null;
  } catch (e) {
    return null;
  }
}

function guardarCache(clave, data) {
  try {
    localStorage.setItem(clave, JSON.stringify({ ts: Date.now(), data: data }));
  } catch (e) {
    // p.ej. Safari en modo privado o cuota llena: la web funciona igual, sin caché
  }
}

// fetch() con timeout: evita que un botón se quede "Enviando..." indefinidamente
// si la red está saturada (ej. wifi del bar con mucho tráfico un día de partido).
function fetchConTimeout(url, options, timeoutMs) {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), timeoutMs);
  return fetch(url, { ...options, signal: controller.signal }).finally(() => clearTimeout(timeoutId));
}

// --- CARRITO: PERSISTENCIA LOCAL ---
// Guarda el carrito en curso para no perderlo si el cliente recarga la página por error.
function guardarCarrito() {
  try {
    localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(cart));
  } catch (e) {
    // Sin almacenamiento disponible: el carrito seguirá funcionando solo en memoria
  }
}

function restaurarCarrito() {
  try {
    const raw = localStorage.getItem(CART_STORAGE_KEY);
    if (!raw) return;
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) cart = parsed;
  } catch (e) {
    // Ignorar carrito guardado corrupto
  }
}

// --- PEDIDO PENDIENTE (aviso persistente si el envío falla) ---
function guardarPedidoPendiente(payload) {
  try {
    localStorage.setItem(PEDIDO_PENDIENTE_KEY, JSON.stringify({
      mesa: payload.mesa,
      items: payload.items,
      notas: payload.notas,
      hora: new Date().toLocaleTimeString()
    }));
  } catch (e) {
    // No se pudo guardar; igualmente se muestra el aviso en pantalla
  }
  mostrarAvisoPedidoPendiente();
}

function limpiarPedidoPendiente() {
  try {
    localStorage.removeItem(PEDIDO_PENDIENTE_KEY);
  } catch (e) {}
  if (cartPendingBanner) cartPendingBanner.classList.add('hidden');
}

function mostrarAvisoPedidoPendiente() {
  if (!cartPendingBanner) return;
  let detalle = null;
  try {
    const raw = localStorage.getItem(PEDIDO_PENDIENTE_KEY);
    if (raw) detalle = JSON.parse(raw);
  } catch (e) {}

  if (!detalle) {
    cartPendingBanner.classList.add('hidden');
    return;
  }

  const lineas = detalle.items.map(i =>
    `${i.cantidad}x ${i.producto}${i.opcion ? ' (' + i.opcion + ')' : ''}`
  ).join(', ');

  cartPendingBanner.innerHTML = `
    <strong>Pedido no confirmado (${escapeHTML(detalle.hora)})</strong>
    <p>Mesa ${escapeHTML(detalle.mesa)}: ${escapeHTML(lineas)}${detalle.notas ? ' — Notas: ' + escapeHTML(detalle.notas) : ''}</p>
    <p>No se pudo enviar por la web. Enséñale esto a un camarero.</p>
    <button type="button" class="btn-dismiss-pending" id="btn-dismiss-pending">Ya avisé, descartar aviso</button>
  `;
  cartPendingBanner.classList.remove('hidden');

  const btnDismiss = document.getElementById('btn-dismiss-pending');
  if (btnDismiss) btnDismiss.addEventListener('click', limpiarPedidoPendiente);
}

// --- INIT APP ---
document.addEventListener('DOMContentLoaded', () => {
  setupEventListeners();
  readRoute();
  updateActionButtons();
  initStatusWidget(); // luz verde/roja y horarios
  setInterval(initStatusWidget, 60000); // se refresca sola, sin recargar la página
  initMesa();
  restaurarCarrito();
  renderCart();
  mostrarAvisoPedidoPendiente();
  renderView();
  loadData();
  loadConfig(); // enlaces, horarios y modo "solo barra" desde la pestaña Config
});

// --- MESA (detección automática vía QR / ?mesa=N) ---
function initMesa() {
  const mesaParam = new URLSearchParams(window.location.search).get('mesa');
  if (mesaParam && mesaParam.trim() !== '') {
    mesaInput.value = mesaParam.trim();
    mesaInput.readOnly = true;
    mesaInput.classList.add('locked');
    const chip = document.getElementById('mesa-chip');
    if (chip) {
      chip.textContent = 'Estás en la mesa ' + mesaParam.trim();
      chip.classList.remove('hidden');
    }
  }
}

// --- NAVEGACIÓN (hash: #inicio, #cafes, #cervezas...) ---
function readRoute() {
  const h = decodeURIComponent(window.location.hash.slice(1));
  if (h === 'horario') return false; // el navegador hace scroll al pie; la vista no cambia
  route = h || 'inicio';
  return true;
}

function onHashChange() {
  if (!readRoute()) return;
  activeSub = 0;
  if (searchTerm) {
    searchTerm = '';
    searchInputEl.value = '';
  }
  renderView();
  window.scrollTo(0, 0);
  const title = document.getElementById('page-title');
  if (title) title.focus({ preventScroll: true });
}

// --- EVENTS ---
function setupEventListeners() {
  btnRetry.addEventListener('click', () => {
    loadData();
  });

  // Buscador por nombre (sin tildes ni mayúsculas); con un pequeño retardo para no repintar en cada tecla
  let searchTimer = null;
  searchInputEl.addEventListener('input', (e) => {
    clearTimeout(searchTimer);
    searchTimer = setTimeout(() => {
      searchTerm = e.target.value;
      renderView();
    }, 120);
  });
  searchInputEl.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') searchInputEl.blur(); // cierra el teclado del móvil
  });

  window.addEventListener('hashchange', onHashChange);

  // Carta: añadir producto y cambiar de subcategoría (delegación: la lista se vuelve a pintar)
  contentEl.addEventListener('click', (e) => {
    const add = e.target.closest('.add');
    if (add) {
      const item = menuData[parseInt(add.dataset.i, 10)];
      if (item) handleAddClick(item);
      return;
    }
    const sub = e.target.closest('[data-sub]');
    if (sub) {
      activeSub = parseInt(sub.dataset.sub, 10) || 0;
      renderView();
    }
  });

  // Carrito: abrir/cerrar
  btnCart.addEventListener('click', openCartDrawer);
  btnCloseCart.addEventListener('click', closeCartDrawer);
  cartOverlay.addEventListener('click', closeCartDrawer);

  // Carrito: cantidad / quitar línea (delegación de eventos, la lista se re-renderiza)
  cartItemsEl.addEventListener('click', (e) => {
    const btn = e.target.closest('button');
    if (!btn) return;
    const idx = parseInt(btn.dataset.idx, 10);
    if (isNaN(idx) || !cart[idx]) return;

    if (btn.classList.contains('btn-remove-line')) {
      cart.splice(idx, 1);
    } else if (btn.dataset.action === 'inc') {
      // Mismo tope que MAX_CANTIDAD en Code.gs: evita que un pedido válido en
      // la UI sea rechazado en silencio por el backend (ver submitOrder).
      if (cart[idx].quantity < MAX_CANTIDAD_LINEA) {
        cart[idx].quantity += 1;
      }
    } else if (btn.dataset.action === 'dec') {
      cart[idx].quantity -= 1;
      if (cart[idx].quantity <= 0) cart.splice(idx, 1);
    }
    renderCart();
  });

  // Carrito: enviar pedido
  btnSubmitOrder.addEventListener('click', submitOrder);

  // Modal de opción (ej. elegir refresco o personalizar café)
  optionModalConfirm.addEventListener('click', () => {
    if (!pendingOptionItem) {
      closeOptionModal();
      return;
    }

    if (optionModalMode === 'select') {
      addToCart(pendingOptionItem, optionModalSelect.value);
    } else if (optionModalMode === 'dulce') {
      if (!dulceNataEl.value) {
        dulceErrorEl.textContent = 'Elige si lo quieres con o sin nata.';
        dulceErrorEl.classList.remove('hidden');
        dulceNataEl.focus();
        return;
      }
      const salsa = dulceSalsaEl.value ? `Salsa ${dulceSalsaEl.value}` : 'Sin salsa';
      const topping = dulceToppingEl.value ? `topping ${dulceToppingEl.value}` : 'sin topping';
      addToCart(pendingOptionItem, `${salsa}, ${topping}, ${dulceNataEl.value.toLowerCase()}`, true);
    } else if (optionModalMode === 'tefrio') {
      const tipo = tefrioTipoEl.value;
      if (tipo === 'bubble' && !tefrioSaborEl.value) {
        tefrioErrorEl.textContent = 'Elige el sabor del bubble.';
        tefrioErrorEl.classList.remove('hidden');
        tefrioSaborEl.focus();
        return;
      }
      const opcion = tipo === 'gas' ? 'Con gas' : tipo === 'bubble' ? `Bubble ${tefrioSaborEl.value}` : null;
      addToCart(pendingOptionItem, opcion, true, TEFRIO_EXTRA[tipo] || 0);
    } else {
      // Café, infusión o chai: mismo texto que la app de camareros (tipo, descafeinado, leche, azúcar)
      if (pendingNeedsType && !coffeeTypeEl.value) {
        optionModalError.textContent = 'Elige qué tipo de café quieres.';
        optionModalError.classList.remove('hidden');
        coffeeTypeEl.focus();
        return;
      }
      const parts = [];
      if (pendingNeedsType) parts.push(coffeeTypeEl.value);
      if (optionModalMode === 'coffee' && coffeeDecafEl.checked) parts.push('Descafeinado');
      if (coffeeMilkEl.value) parts.push(coffeeMilkEl.value);
      parts.push(coffeeSweetenerEl.value);
      addToCart(pendingOptionItem, parts.join(', '), true);
    }

    closeOptionModal();
  });

  coffeeTypeEl.addEventListener('change', () => {
    if (coffeeTypeEl.value) {
      optionModalError.classList.add('hidden');
      optionModalError.textContent = '';
    }
  });

  optionModalCancel.addEventListener('click', closeOptionModal);
  optionOverlay.addEventListener('click', closeOptionModal);
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !optionModal.classList.contains('hidden')) {
      closeOptionModal();
    }
  });

  dulceNataEl.addEventListener('change', () => dulceErrorEl.classList.add('hidden'));

  tefrioTipoEl.addEventListener('change', () => {
    rowBubble.classList.toggle('hidden', tefrioTipoEl.value !== 'bubble');
    tefrioErrorEl.classList.add('hidden');
  });

  // Escape cierra el pedido (el modal de opciones tiene su propio Escape)
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && cartDrawer.classList.contains('open') && optionModal.classList.contains('hidden')) {
      closeCartDrawer();
    }
  });
}


// --- CARGA DE LA CARTA (Google Sheets publicado) ---
async function loadData() {
  errorContainer.classList.add('hidden');
  if (menuData.length === 0) {
    const cartaCacheada = leerCache('carta_cache');
    if (cartaCacheada && cartaCacheada.length > 0) {
      // Carga instantánea: pintamos la última carta guardada mientras sincronizamos
      menuData = cartaCacheada;
    }
    renderView();
  }

  const isPublished = SPREADSHEET_ID.startsWith('2PACX');
  const apiUrl = isPublished
    ? `https://docs.google.com/spreadsheets/d/e/${SPREADSHEET_ID}/pub?output=csv&gid=1419609544`
    : `https://docs.google.com/spreadsheets/d/${SPREADSHEET_ID}/gviz/tq?tqx=out:json`;

  try {
    const response = await fetchConTimeout(apiUrl, {}, FETCH_TIMEOUT_MS);
    if (!response.ok) throw new Error(`HTTP error! status: ${response.status}`);

    const text = await response.text();
    const parsedData = isPublished ? parseCSVMenu(text) : parseGoogleSheetsJSON(text);

    if (!parsedData || parsedData.length === 0) {
      throw new Error('No se obtuvieron registros o formato incorrecto.');
    }
    menuData = parsedData;
    guardarCache('carta_cache', parsedData);
  } catch (error) {
    console.warn('Fallo al conectar con Google Sheets. Motivo:', error.message);
    if (menuData.length > 0) return; // hay copia guardada: seguimos con la última carta
    // Sin copia ni conexión: error con botón de reintento
    contentEl.innerHTML = '';
    errorContainer.classList.remove('hidden');
    return;
  }

  renderView();
}


// --- CSV PARSING UTILITIES ---
function parseCSV(csvText) {
  const lines = [];
  let row = [""];
  let inQuotes = false;

  for (let i = 0; i < csvText.length; i++) {
    const c = csvText[i];
    const next = csvText[i+1];
    
    if (c === '"') {
      if (inQuotes && next === '"') {
        row[row.length - 1] += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (c === ',' && !inQuotes) {
      row.push("");
    } else if ((c === '\r' || c === '\n') && !inQuotes) {
      if (c === '\r' && next === '\n') {
        i++;
      }
      lines.push(row);
      row = [""];
    } else {
      row[row.length - 1] += c;
    }
  }
  if (row.length > 1 || row[0] !== "") {
    lines.push(row);
  }
  return lines;
}

function parseCSVMenu(csvText) {
  try {
    const rows = parseCSV(csvText);
    if (rows.length < 2) return null;
    
    // Normalizar encabezados
    const headers = rows[0].map(h => h.trim().toLowerCase());
    
    const productIdx = headers.findIndex(h => h === 'producto' || h === 'nombre' || h === 'name');
    const priceIdx = headers.findIndex(h => h === 'precio' || h === 'price');
    const categoryIdx = headers.findIndex(h => h === 'categoria' || h === 'category');
    const descIdx = headers.findIndex(h => h === 'descripcion' || h === 'description');
    const availableIdx = headers.findIndex(h => h === 'disponible' || h === 'available');
    const imageIdx = headers.findIndex(h => h === 'imagen_url' || h === 'image_url' || h === 'image' || h === 'imagen');
    const customizableIdx = headers.findIndex(h => h === 'personalizable' || h === 'opciones_de' || h === 'customizable');

    const items = [];
    for (let i = 1; i < rows.length; i++) {
      const row = rows[i];
      if (row.length < 2) continue; // Saltar filas vacías

      const name = productIdx !== -1 && row[productIdx] ? row[productIdx].trim() : '';
      const priceStr = priceIdx !== -1 && row[priceIdx] ? row[priceIdx].trim() : '0';
      const category = categoryIdx !== -1 && row[categoryIdx] ? row[categoryIdx].trim() : 'Otros';
      const description = descIdx !== -1 && row[descIdx] ? row[descIdx].trim() : '';
      const availableStr = availableIdx !== -1 && row[availableIdx] ? row[availableIdx].trim().toLowerCase() : 'true';
      const imageUrl = imageIdx !== -1 && row[imageIdx] ? row[imageIdx].trim() : '';
      const customizable = customizableIdx !== -1 && row[customizableIdx] ? row[customizableIdx].trim() : '';

      if (!name) continue; // Ignorar si no tiene nombre

      // Parsear precio (soporta comas europeas: 1,40 -> 1.40)
      const sanitizedPrice = priceStr.replace(',', '.').replace(/[^\d.]/g, '');
      const price = parseFloat(sanitizedPrice) || 0;

      let available = true;
      if (availableStr === 'false' || availableStr === 'no' || availableStr === '0') {
        available = false;
      }

      // Los productos agotados se mantienen (no se ocultan) para poder mostrarlos
      // atenuados con badge "Agotado" y bloquear su compra en el carrito.
      items.push({
        id: i,
        category: category,
        name: name,
        description: description,
        price: price,
        available: available,
        imageUrl: imageUrl,
        customizable: customizable
      });
    }
    return items;
  } catch (err) {
    console.error("Error al parsear el menú CSV:", err);
    return null;
  }
}

/**
 * Google Visualization JSON response parser
 */
function parseGoogleSheetsJSON(rawText) {
  try {
    // Google Sheets API returns: google.visualization.Query.setResponse({ ... });
    const match = rawText.match(/google\.visualization\.Query\.setResponse\(([\s\S\w\W]*)\);/);
    if (!match || !match[1]) return null;
    
    const json = JSON.parse(match[1]);
    const table = json.table;
    if (!table || !table.cols || !table.rows) return null;
    
    // Map column labels/headers
    const headers = table.cols.map(col => col.label ? col.label.trim() : '');
    
    // Map rows to raw objects
    const rawRows = table.rows.map(row => {
      const obj = {};
      row.c.forEach((cell, idx) => {
        const header = headers[idx] || `col_${idx}`;
        obj[header] = cell ? cell.v : null;
      });
      return obj;
    });
    
    // Normalize and filter properties (Spanish/English support)
    return rawRows.map(row => {
      const normalized = {};
      for (const key in row) {
        const lowerKey = key.toLowerCase().trim();
        const value = row[key];
        
        if (lowerKey === 'id') normalized.id = value;
        else if (lowerKey === 'categoria' || lowerKey === 'category') normalized.category = value;
        else if (lowerKey === 'nombre' || lowerKey === 'name') normalized.name = value;
        else if (lowerKey === 'descripcion' || lowerKey === 'description') normalized.description = value;
        else if (lowerKey === 'precio' || lowerKey === 'price') {
          // Parse float price securely
          const parsedPrice = parseFloat(value);
          normalized.price = isNaN(parsedPrice) ? value : parsedPrice;
        }
        else if (lowerKey === 'disponible' || lowerKey === 'available') {
          // Normalize boolean available
          if (value === 'TRUE' || value === true || value === 1 || value === 'true') {
            normalized.available = true;
          } else if (value === 'FALSE' || value === false || value === 0 || value === 'false') {
            normalized.available = false;
          } else {
            normalized.available = true; // Default to available
          }
        }
        else if (lowerKey === 'imagen_url' || lowerKey === 'image_url' || lowerKey === 'imagen' || lowerKey === 'image') {
          normalized.imageUrl = value;
        }
        else if (lowerKey === 'personalizable' || lowerKey === 'opciones_de' || lowerKey === 'customizable') {
          normalized.customizable = value;
        }
      }
      return normalized;
    }).filter(item => item.name); // Los agotados se mantienen para mostrarlos como "Agotado"
    
  } catch (err) {
    console.error("Error al parsear el JSON de Google Sheets:", err);
    return null;
  }
}

// --- RENDER FUNCTIONS ---

// Escapa texto antes de insertarlo en innerHTML (los datos vienen del Sheet o del usuario)
function escapeHTML(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

// --- VISTAS ---

// Bloques de la portada: cada uno agrupa varias categorías de la hoja (que pasan a ser pestañas).
// Las categorías nuevas que no estén aquí aparecen solas en un bloque "Otros".
const MACROS = [
  { id: 'cafes', name: 'Cafés e infusiones', cats: ['Cafés', 'Chai', 'Infusiones'] },
  { id: 'cervezas', name: 'Cervezas', cats: ['Cerveza'] },
  { id: 'refrescos', name: 'Refrescos y zumos', cats: ['Refrescos', 'Batidos y Zumos', 'Té Frío'] },
  { id: 'copas', name: 'Copas', cats: ['Ron', 'Whisky', 'Ginebra', 'Vodka', 'Licores'] },
  { id: 'cocteles', name: 'Cócteles y vinos', cats: ['Cocteles', 'Coctel del Dia', 'Vinos'] },
  // Se muestra siempre; mientras no haya productos en la hoja enseña el mensaje (categoría «Dulces» en el Sheet)
  { id: 'dulces', name: 'Dulces', cats: ['Dulces'], mensaje: 'Consulta los dulces del día' }
];
const ETIQUETAS_CATEGORIA = {
  'cerveza': 'Cervezas', 'cocteles': 'Cócteles', 'coctel del dia': 'Cóctel del día',
  'te frio': 'Té frío', 'batidos y zumos': 'Zumos y batidos'
};

function etiquetaCategoria(cat) {
  return ETIQUETAS_CATEGORIA[normalizeText(cat)] || cat;
}

function buildGroups() {
  const porCategoria = new Map();
  menuData.forEach(item => {
    const cat = item.category || 'Otros';
    if (esCategoriaOculta(cat)) return;
    if (!porCategoria.has(cat)) porCategoria.set(cat, []);
    porCategoria.get(cat).push(item);
  });

  const usadas = new Set();
  const groups = [];
  MACROS.forEach(m => {
    const subs = [];
    m.cats.forEach(nombre => {
      porCategoria.forEach((items, cat) => {
        if (!usadas.has(cat) && normalizeText(cat) === normalizeText(nombre)) {
          usadas.add(cat);
          subs.push({ cat: cat, label: etiquetaCategoria(cat), items: items });
        }
      });
    });
    if (subs.length) groups.push({ id: m.id, name: m.name, subs: subs });
    else if (m.mensaje) groups.push({ id: m.id, name: m.name, subs: [], mensaje: m.mensaje });
  });

  const sobrantes = [...porCategoria.keys()].filter(c => !usadas.has(c));
  if (sobrantes.length) {
    groups.push({
      id: 'otros', name: 'Otros',
      subs: sobrantes.map(cat => ({ cat: cat, label: etiquetaCategoria(cat), items: porCategoria.get(cat) }))
    });
  }
  groups.forEach(g => { g.count = g.subs.reduce((a, s) => a + s.items.length, 0); });
  return groups;
}

function priceText(price) {
  return typeof price === 'number' ? price.toFixed(2).replace('.', ',') + ' €' : escapeHTML(price);
}

function productosTexto(n) {
  return n + (n === 1 ? ' producto' : ' productos');
}

function rowHTML(item, mostrarCategoria) {
  const idx = menuData.indexOf(item);
  const disponible = item.available !== false;
  const dibujo = window.Ilus ? window.Ilus.forItem(item) : '';
  const descripcion = item.description && String(item.description).trim() !== ''
    ? `<p class="ds">${escapeHTML(item.description)}</p>` : '';
  const categoria = mostrarCategoria ? `<p class="cn">${escapeHTML(etiquetaCategoria(item.category))}</p>` : '';
  let fin = `<span class="pr">${priceText(item.price)}</span>`;
  if (!disponible) {
    fin += '<span class="tag">Agotado</span>';
  } else if (ordersEnabled) {
    fin += `<button type="button" class="add" data-i="${idx}" aria-label="Añadir ${escapeHTML(item.name)} al pedido">+</button>`;
  }
  return `<article class="row${disponible ? '' : ' off'}">
    <div class="coaster" aria-hidden="true">${dibujo}</div>
    <div><h3 class="nm">${escapeHTML(item.name)}</h3>${descripcion}${categoria}</div>
    <div class="end">${fin}</div>
  </article>`;
}

function homeHTML(groups) {
  return groups.map((g, i) => `
    <a class="blk${i % 2 === 1 ? ' red' : ''}" href="#${escapeHTML(g.id)}">
      <div class="in">
        <div><h2>${escapeHTML(g.name)}</h2><p>${g.count ? productosTexto(g.count) : escapeHTML(g.mensaje || '')}</p></div>
        <div class="coaster" aria-hidden="true">${window.Ilus ? window.Ilus.forMacro(g.id) : ''}</div>
      </div>
    </a>`).join('');
}

function categoryHTML(g) {
  if (!g.subs.length) {
    return `<div class="in page">
      <a class="back" href="#inicio">‹ Carta</a>
      <div class="cat-head"><h1 id="page-title" tabindex="-1">${escapeHTML(g.name)}</h1><p>${escapeHTML(g.mensaje || '')}</p></div>
    </div>`;
  }
  if (activeSub >= g.subs.length) activeSub = 0;
  const sub = g.subs[activeSub];
  const tabs = g.subs.length > 1
    ? `<div class="tabs" role="group" aria-label="Subcategorías">${g.subs.map((s, i) =>
        `<button type="button" data-sub="${i}" aria-pressed="${i === activeSub}">${escapeHTML(s.label)}</button>`).join('')}</div>`
    : '';
  return `<div class="in page">
    <a class="back" href="#inicio">‹ Carta</a>
    <div class="cat-head"><h1 id="page-title" tabindex="-1">${escapeHTML(g.name)}</h1><p>${productosTexto(g.count)}</p></div>
    ${tabs}
    ${normalizeText(sub.cat) === 'te frio' ? `<p class="nota-precios">Con gas +${priceText(TEFRIO_EXTRA.gas)} · Bubble tea +${priceText(TEFRIO_EXTRA.bubble)}</p>` : ''}
    ${sub.items.map(item => rowHTML(item, false)).join('')}
  </div>`;
}

function resultsHTML(q) {
  const encontrados = menuData
    .filter(item => !esCategoriaOculta(item.category) && normalizeText(item.name).includes(q))
    .sort((a, b) => {
      const aEmpieza = normalizeText(a.name).startsWith(q) ? 0 : 1;
      const bEmpieza = normalizeText(b.name).startsWith(q) ? 0 : 1;
      return aEmpieza - bEmpieza || String(a.name).localeCompare(String(b.name), 'es');
    });
  const titulo = encontrados.length
    ? `<h1>${encontrados.length === 1 ? '1 resultado' : encontrados.length + ' resultados'}</h1>`
    : '<h1>Sin resultados</h1>';
  const cuerpo = encontrados.length
    ? encontrados.map(item => rowHTML(item, true)).join('')
    : `<p class="empty">No hay nada que se llame «${escapeHTML(searchTerm.trim())}». Prueba con otra palabra o mira la carta por categorías.</p>`;
  return `<div class="in page"><div class="cat-head">${titulo}</div>${cuerpo}</div>`;
}

function renderView() {
  const q = normalizeText(searchTerm);
  const enInicio = route === 'inicio';

  if (menuData.length === 0) {
    heroEl.classList.toggle('hidden', !enInicio);
    contentEl.innerHTML = errorContainer.classList.contains('hidden')
      ? '<div class="in loading" aria-hidden="true"><i></i><i></i><i></i></div>' : '';
    return;
  }

  const groups = buildGroups();
  let grupo = groups.find(g => g.id === route);
  if (!enInicio && !grupo) {
    route = 'inicio';
    grupo = null;
  }
  const home = route === 'inicio';

  heroEl.classList.toggle('hidden', !(home && !q));
  if (q) {
    contentEl.innerHTML = resultsHTML(q);
    document.title = 'Buscar · Atlantida Cafe';
  } else if (home) {
    contentEl.innerHTML = homeHTML(groups);
    document.title = 'Atlantida Cafe · Café, cervezas y copas en El Torcal, Málaga';
  } else {
    contentEl.innerHTML = categoryHTML(grupo);
    document.title = grupo.name + ' · Atlantida Cafe';
  }
}

// El botón del pedido solo aparece cuando hay algo en el carrito y los pedidos están activos
function syncCartButton() {
  const count = cart.reduce((sum, l) => sum + l.quantity, 0);
  const visible = ordersEnabled && count > 0;
  btnCart.classList.toggle('hidden', !visible);
  document.body.classList.toggle('has-cart', visible);
}

// --- CARRITO Y PEDIDOS ---

function normalizeText(str) {
  return String(str ?? '')
    .trim()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
}

// Leche disponible según la bebida: [valor que se envía, texto que se ve]
const LECHES_BEBIDA = {
  coffee: [['', 'Normal'], ['Sin lactosa', 'Sin lactosa'], ['Leche vegetal', 'Leche vegetal']],
  infusion: [['Agua', 'Agua'], ['Leche', 'Leche'], ['Leche sin lactosa', 'Leche sin lactosa'], ['Leche vegetal', 'Leche vegetal']],
  chai: [['Leche', 'Leche'], ['Leche sin lactosa', 'Leche sin lactosa'], ['Leche vegetal', 'Leche vegetal']],
  azucar: [['', '']]   // sin leche que elegir
};

// 'coffee' | 'infusion' | 'chai' | null (el resto de productos no llevan opciones propias)
function drinkKind(item) {
  if (isCoffeeCustomizable(item)) return 'coffee';
  const cat = normalizeText(item.category);
  if (cat === 'infusiones') return 'infusion';
  if (cat === 'chai') return 'chai';
  if (cat === 'dulces' && DULCE_CON_OPCIONES.test(normalizeText(item.name))) return 'dulce';
  if (cat === 'te frio') return 'tefrio';   // normal, con gas o bubble tea
  // Colacao y descafeinado de sobre: leche + azúcar, como el chai (sin tipo de café)
  if ((cat === 'cafes' || cat === 'cafe') && BEBIDAS_CON_LECHE.has(normalizeText(item.name))) return 'chai';
  // Café bombón: solo se elige el azúcar
  if ((cat === 'cafes' || cat === 'cafe') && normalizeText(item.name) === 'cafe bombon') return 'azucar';
  return null;
}

// Té frío: Normal (por defecto), Con gas o Bubble tea con sabor (solo los sabores que no estén agotados)
function openTefrioModal(item) {
  pendingOptionItem = item;
  optionModalMode = 'tefrio';
  optionModalTitle.textContent = `${item.name} — personaliza tu té`;
  optionModalSelect.classList.add('hidden');
  coffeeOptionsEl.classList.add('hidden');
  tefrioOptionsEl.classList.remove('hidden');
  const sabores = menuData.filter(p => normalizeText(p.category) === '_bubble' && p.available !== false);
  tefrioSaborEl.innerHTML = sabores.map(p => `<option value="${escapeHTML(p.name)}">${escapeHTML(p.name)}</option>`).join('');
  const opcionBubble = [...tefrioTipoEl.options].find(o => o.value === 'bubble');
  // Cada opción enseña su precio final
  const base = typeof item.price === 'number' ? item.price : 0;
  const conPrecio = (nombre, extra) => `${nombre} · ${priceText(base + extra)}`;
  tefrioTipoEl.options[0].textContent = conPrecio('Normal', 0);
  [...tefrioTipoEl.options].find(o => o.value === 'gas').textContent = conPrecio('Con gas', TEFRIO_EXTRA.gas);
  opcionBubble.disabled = sabores.length === 0;
  opcionBubble.textContent = sabores.length ? conPrecio('Bubble tea', TEFRIO_EXTRA.bubble) : 'Bubble tea (agotado)';
  tefrioTipoEl.value = '';
  rowBubble.classList.add('hidden');
  tefrioErrorEl.textContent = '';
  tefrioErrorEl.classList.add('hidden');
  optionOverlay.classList.remove('hidden');
  optionModal.classList.remove('hidden');
}

// Crepe, gofre o tortitas: salsa y topping opcionales; la nata hay que elegirla
function openDulceModal(item) {
  pendingOptionItem = item;
  optionModalMode = 'dulce';
  optionModalTitle.textContent = `${item.name} — elige lo que lleva`;
  optionModalSelect.classList.add('hidden');
  coffeeOptionsEl.classList.add('hidden');
  tefrioOptionsEl.classList.add('hidden');
  const opciones = (vacia, lista) => `<option value="">${vacia}</option>` +
    lista.map(n => `<option value="${escapeHTML(n)}">${escapeHTML(n)}</option>`).join('');
  dulceSalsaEl.innerHTML = opciones('Sin salsa', SALSAS);
  dulceToppingEl.innerHTML = opciones('Sin topping', TOPPINGS);
  dulceNataEl.value = '';
  dulceErrorEl.classList.add('hidden');
  dulceOptionsEl.classList.remove('hidden');
  optionOverlay.classList.remove('hidden');
  optionModal.classList.remove('hidden');
}

function openDrinkModal(item, kind) {
  dulceOptionsEl.classList.add('hidden');
  if (kind === 'dulce') {
    openDulceModal(item);
    return;
  }
  if (kind === 'tefrio') {
    openTefrioModal(item);
    return;
  }
  tefrioOptionsEl.classList.add('hidden');
  // El capuchino siempre es igual: no pide tipo de café. Infusiones y chais tampoco.
  const sinTipo = kind !== 'coffee' || normalizeText(item.name).includes('capuch');
  pendingOptionItem = item;
  optionModalMode = kind;
  pendingNeedsType = !sinTipo;
  optionModalTitle.textContent = kind === 'coffee' ? `${item.name} — personaliza tu café` : `${item.name} — personaliza tu bebida`;
  optionModalSelect.classList.add('hidden');
  coffeeOptionsEl.classList.remove('hidden');
  rowType.classList.toggle('hidden', sinTipo);
  rowDecaf.classList.toggle('hidden', kind !== 'coffee');
  document.getElementById('row-milk').classList.toggle('hidden', kind === 'azucar');
  milkLabel.textContent = kind === 'coffee' ? 'Leche' : 'Con';
  coffeeMilkEl.innerHTML = LECHES_BEBIDA[kind].map(([valor, texto]) =>
    `<option value="${escapeHTML(valor)}">${escapeHTML(texto)}</option>`).join('');
  coffeeMilkEl.selectedIndex = 0;
  coffeeDecafEl.checked = false;
  coffeeSweetenerEl.value = 'Sin azúcar';
  coffeeTypeEl.value = '';
  optionModalError.textContent = '';
  optionModalError.classList.add('hidden');
  optionOverlay.classList.remove('hidden');
  optionModal.classList.remove('hidden');
}

function isCoffeeCustomizable(item) {
  const normCustom = normalizeText(item.customizable);
  if (normCustom === 'cafe' || normCustom === 'cafes') return true;
  const normCat = normalizeText(item.category);
  if (normCat === 'cafes' || normCat === 'cafe') {
    return !COFFEE_EXCLUDED_PRODUCTS.has(normalizeText(item.name));
  }
  return false;
}

// Si el producto es un café personalizable o tiene columna "Personalizable",
// abre el modal correspondiente antes de añadirlo al carrito.
function handleAddClick(item) {
  if (!ordersEnabled) return;

  const bebida = drinkKind(item);
  if (bebida) {
    openDrinkModal(item, bebida);
    return;
  }

  if (item.customizable) {
    const pool = menuData.filter(p => p.category === item.customizable && p.available !== false);
    if (pool.length === 0) {
      addToCart(item, null);
      return;
    }
    pendingOptionItem = item;
    optionModalMode = 'select';
    dulceOptionsEl.classList.add('hidden');
    optionModalTitle.textContent = `${item.name} — elige tu opción`;
    coffeeOptionsEl.classList.add('hidden');
    tefrioOptionsEl.classList.add('hidden');
    optionModalSelect.classList.remove('hidden');
    const sinRefrescoOption = `<option value="">Sin refresco (solo o con hielo)</option>`;
    optionModalSelect.innerHTML = sinRefrescoOption + pool.map(p => `<option value="${escapeHTML(p.name)}">${escapeHTML(p.name)}</option>`).join('');
    optionOverlay.classList.remove('hidden');
    optionModal.classList.remove('hidden');
  } else {
    addToCart(item, null);
  }
}

function closeOptionModal() {
  pendingOptionItem = null;
  optionOverlay.classList.add('hidden');
  optionModal.classList.add('hidden');
}

function addToCart(item, opcion, literal, extra) {
  const key = item.name + '|' + (opcion || '');
  const existing = cart.find(line => line.key === key);
  if (existing) {
    if (existing.quantity >= MAX_CANTIDAD_LINEA) return;
    existing.quantity += 1;
  } else {
    cart.push({
      key: key,
      name: item.name,
      price: (typeof item.price === 'number' ? item.price : 0) + (extra || 0),
      quantity: 1,
      opcion: opcion || null,
      literal: !!literal   // true: la opción ya es una frase completa (no se le antepone «con»)
    });
  }
  renderCart();
}

function renderCart() {
  guardarCarrito();
  const count = cart.reduce((sum, l) => sum + l.quantity, 0);
  cartCountEl.textContent = count;
  const etiquetaCantidad = document.getElementById('cart-count-label');
  if (etiquetaCantidad) etiquetaCantidad.textContent = count === 1 ? 'artículo' : 'artículos';
  syncCartButton();

  if (cart.length === 0) {
    cartItemsEl.innerHTML = '<p class="cart-empty" id="cart-empty">Tu carrito está vacío.</p>';
    cartTotalRow.textContent = '';
    return;
  }

  cartItemsEl.innerHTML = cart.map((line, idx) => {
    const opcionLabel = line.opcion
      ? (line.literal || COFFEE_TYPES_REGEX.test(line.opcion) ? line.opcion : `con ${line.opcion}`)
      : '';
    return `
    <div class="cart-line">
      <div class="cart-line-info">
        <span class="cart-line-name">${escapeHTML(line.name)}</span>
        ${opcionLabel ? `<span class="cart-line-option">${escapeHTML(opcionLabel)}</span>` : ''}
      </div>
      <div class="cart-line-controls">
        <button class="btn-qty" data-idx="${idx}" data-action="dec" aria-label="Quitar una unidad">-</button>
        <span class="cart-line-qty">${line.quantity}</span>
        <button class="btn-qty" data-idx="${idx}" data-action="inc" aria-label="Añadir una unidad">+</button>
        <button class="btn-remove-line" data-idx="${idx}" aria-label="Quitar producto">×</button>
      </div>
    </div>
  `;
  }).join('');

  const total = cart.reduce((sum, l) => sum + (l.price * l.quantity), 0);
  cartTotalRow.textContent = `Total aprox: ${total.toFixed(2).replace('.', ',')} €`;

}

function openCartDrawer() {
  if (!ordersEnabled) return;
  cartOverlay.classList.remove('hidden');
  cartDrawer.classList.remove('hidden');
  cartDrawer.classList.add('open');
  cartDrawer.setAttribute('aria-hidden', 'false');
  lastFocusedBeforeCart = document.activeElement;
  setTimeout(() => btnCloseCart.focus(), 50);
}

function closeCartDrawer() {
  cartDrawer.classList.remove('open');
  cartDrawer.setAttribute('aria-hidden', 'true');
  setTimeout(() => {
    cartOverlay.classList.add('hidden');
    cartDrawer.classList.add('hidden');
    if (lastFocusedBeforeCart && lastFocusedBeforeCart.focus) lastFocusedBeforeCart.focus();
  }, 350);
}

async function submitOrder() {
  if (!ordersEnabled) {
    cartFeedback.textContent = ordersDisabledMessage;
    cartFeedback.className = 'cart-feedback error';
    return;
  }

  const mesa = mesaInput.value.trim();
  cartFeedback.textContent = '';
  cartFeedback.className = 'cart-feedback';

  if (!mesa) {
    cartFeedback.textContent = 'Indica el número de mesa antes de enviar.';
    cartFeedback.classList.add('error');
    mesaInput.focus();
    return;
  }
  if (cart.length === 0) {
    cartFeedback.textContent = 'Tu carrito está vacío.';
    cartFeedback.classList.add('error');
    return;
  }

  const payload = {
    mesa: mesa,
    items: cart.map(l => ({ producto: l.name, cantidad: l.quantity, opcion: l.opcion || '' })),
    notas: cartNotesEl.value.trim(),
    token: ORDERS_TOKEN
  };

  btnSubmitOrder.disabled = true;
  btnSubmitOrder.innerHTML = '<span>Enviando...</span>';

  // Hasta 2 intentos: si el primero falla por red/timeout/cuota, se reintenta una vez
  // antes de dar el pedido por perdido (crítico en un día de mucho tráfico simultáneo).
  const MAX_INTENTOS = 2;
  let ultimoError = null;
  let enviado = false;

  for (let intento = 1; intento <= MAX_INTENTOS && !enviado; intento++) {
    try {
      // Content-Type text/plain evita el preflight CORS que Apps Script no maneja bien;
      // el backend igualmente lee el JSON desde el cuerpo de la petición.
      const response = await fetchConTimeout(ORDERS_ENDPOINT, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify(payload)
      }, FETCH_TIMEOUT_MS);
      if (!response.ok) throw new Error('HTTP ' + response.status);

      // Apps Script siempre responde HTTP 200 aunque el pedido se rechace
      // internamente (ej. validación fallida), así que hay que comprobar
      // el campo "ok" del cuerpo — si no, un pedido rechazado se mostraría
      // como enviado con éxito sin que llegue nada a Telegram.
      const data = await response.json();
      if (!data.ok) throw new Error(data.error || 'El backend rechazó el pedido.');
      enviado = true;
    } catch (err) {
      ultimoError = err;
      if (intento < MAX_INTENTOS) {
        await new Promise(resolve => setTimeout(resolve, 1500));
      }
    }
  }

  if (enviado) {
    const mesaConfirmada = mesa;
    cart = [];
    cartNotesEl.value = '';
    renderCart();
    limpiarPedidoPendiente();
    cartFeedback.textContent = `Pedido enviado — Mesa ${mesaConfirmada}. ¡Gracias!`;
    cartFeedback.classList.add('success');
  } else {
    console.error('Error al enviar el pedido tras reintento:', ultimoError);
    guardarPedidoPendiente(payload);
    cartFeedback.textContent = 'No se pudo enviar el pedido tras varios intentos. Avisa a un camarero — hemos guardado el detalle arriba.';
    cartFeedback.classList.add('error');
  }

  btnSubmitOrder.disabled = false;
  btnSubmitOrder.innerHTML = '<span>Enviar pedido</span>';
}

// --- CONFIG INGESTION (GOOGLE SHEETS SHEET2) ---

// Mapa de nombres de día (con y sin tilde) a índice de getDay()
const DIAS_CONFIG = {
  'domingo': 0, 'lunes': 1, 'martes': 2, 'miercoles': 3, 'miércoles': 3,
  'jueves': 4, 'viernes': 5, 'sabado': 6, 'sábado': 6
};

// Horarios definidos en el Sheet durante esta carga; si hay alguno, reemplazan al fallback
let horariosSheet = null;
// Estado de pedidos leído del Sheet durante esta carga (por defecto activos)
let ordersEnabledSheet = true;
let ordersDisabledMsgSheet = DEFAULT_ORDERS_DISABLED_MSG;

function applyOrdersEnabledUI(prevOrdersEnabled) {
  if (ordersDisabledBanner) {
    ordersDisabledBanner.classList.toggle('hidden', ordersEnabled);
  }
  if (ordersDisabledText) {
    ordersDisabledText.textContent = ordersDisabledMessage;
  }
  syncCartButton();
  if (!ordersEnabled) {
    if (cartDrawer && cartDrawer.classList.contains('open')) closeCartDrawer();
    if (optionModal && !optionModal.classList.contains('hidden')) closeOptionModal();
  }
  if (prevOrdersEnabled !== ordersEnabled && menuData.length > 0) {
    renderView();
  }
}

// Aplica una pareja clave/valor de la pestaña Config (enlaces, horarios o estado de pedidos)
function aplicarConfigClave(key, val) {
  if (key === 'instagram_url' || key === 'instagram') configLinks.instagram_url = val;
  else if (key === 'google_maps_url' || key === 'maps' || key === 'location') configLinks.google_maps_url = val;
  else if (key === 'reviews_url' || key === 'reviews' || key === 'reseñas') configLinks.reviews_url = val;
  else if (key === 'pedidos_activos') {
    const norm = normalizeText(val);
    ordersEnabledSheet = !(norm === 'false' || norm === 'no' || norm === '0' || norm === 'off' || norm === 'desactivado' || norm === 'bloqueado');
  }
  else if (key === 'solo_barra') {
    const norm = normalizeText(val);
    if (norm === 'true' || norm === 'si' || norm === '1' || norm === 'on' || norm === 'activado') {
      ordersEnabledSheet = false;
    } else if (norm === 'false' || norm === 'no' || norm === '0' || norm === 'off') {
      ordersEnabledSheet = true;
    }
  }
  else if (key === 'mensaje_solo_barra' || key === 'pedidos_bloqueados_mensaje') {
    if (val.trim()) ordersDisabledMsgSheet = val.trim();
  }
  else if (key.startsWith('horario_')) {
    const dia = DIAS_CONFIG[key.slice('horario_'.length)];
    if (dia === undefined) return;
    if (!horariosSheet) horariosSheet = {};
    // Formato esperado: "16:00-00:00"; "cerrado" (o formato inválido) = día cerrado
    const m = val.match(/^(\d{1,2}:\d{2})\s*-\s*(\d{1,2}:\d{2})$/);
    if (m) horariosSheet[dia] = { open: m[1], close: m[2] };
  }
}

// Activar los horarios del Sheet (o volver al respaldo si el Sheet ya no define ninguno)
function aplicarHorariosSheet() {
  openingHours = horariosSheet || openingHoursDefecto;
  initStatusWidget();
}

function parseCSVConfig(csvText) {
  try {
    const rows = parseCSV(csvText);
    if (rows.length < 2) return;

    const headers = rows[0].map(h => h.trim().toLowerCase());
    const keyIdx = headers.findIndex(h => h === 'clave' || h === 'key');
    const valIdx = headers.findIndex(h => h === 'valor' || h === 'value');

    if (keyIdx === -1 || valIdx === -1) return;

    rows.slice(1).forEach(row => {
      if (row.length < 2) return;
      const key = row[keyIdx] ? row[keyIdx].trim().toLowerCase() : '';
      const val = row[valIdx] ? row[valIdx].trim() : '';
      if (key && val) aplicarConfigClave(key, val);
    });
    console.log("Configuración cargada desde CSV de Google Sheets:", configLinks);
  } catch (err) {
    console.error("Error al parsear el config CSV:", err);
  }
}

async function loadConfig() {
  // Arranque instantáneo: aplicar la última config guardada mientras llega la fresca
  const configCacheada = leerCache('config_cache');
  if (configCacheada) {
    if (configCacheada.links) configLinks = { ...configLinks, ...configCacheada.links };
    if (configCacheada.horarios) {
      openingHours = configCacheada.horarios;
      initStatusWidget();
    }
    const prevEnabled = ordersEnabled;
    if (typeof configCacheada.ordersEnabled === 'boolean') {
      ordersEnabled = configCacheada.ordersEnabled;
    }
    if (configCacheada.ordersDisabledMessage) {
      ordersDisabledMessage = configCacheada.ordersDisabledMessage;
    }
    applyOrdersEnabledUI(prevEnabled);
    updateActionButtons();
  }

  const isPublished = SPREADSHEET_ID.startsWith('2PACX');
  const configUrl = isPublished
    ? `https://docs.google.com/spreadsheets/d/e/${SPREADSHEET_ID}/pub?output=csv&gid=331338235`
    : `https://docs.google.com/spreadsheets/d/${SPREADSHEET_ID}/gviz/tq?tqx=out:json&sheet=Config`;

  try {
    const response = await fetchConTimeout(configUrl, {}, FETCH_TIMEOUT_MS);
    if (!response.ok) throw new Error("No config sheet");
    const text = await response.text();

    horariosSheet = null;
    ordersEnabledSheet = true;
    ordersDisabledMsgSheet = DEFAULT_ORDERS_DISABLED_MSG;
    if (isPublished) {
      parseCSVConfig(text);
    } else {
      // Ingesta JSON tradicional (gviz)
      const match = text.match(/google\.visualization\.Query\.setResponse\(([\s\S\w\W]*)\);/);
      if (!match || !match[1]) return;

      const json = JSON.parse(match[1]);
      const table = json.table;
      if (!table || !table.rows) return;

      table.rows.forEach(r => {
        if (r.c && r.c[0] && r.c[1]) {
          const key = r.c[0].v != null ? r.c[0].v.toString().trim().toLowerCase() : '';
          const val = r.c[1].v != null ? r.c[1].v.toString().trim() : '';
          if (key && val) aplicarConfigClave(key, val);
        }
      });
      console.log("Configuración de enlaces cargada con éxito de Google Sheets:", configLinks);
    }
    const prevEnabled = ordersEnabled;
    ordersEnabled = ordersEnabledSheet;
    ordersDisabledMessage = ordersDisabledMsgSheet;
    applyOrdersEnabledUI(prevEnabled);
    aplicarHorariosSheet();
    guardarCache('config_cache', {
      links: configLinks,
      horarios: horariosSheet,
      ordersEnabled: ordersEnabled,
      ordersDisabledMessage: ordersDisabledMessage
    });
  } catch (e) {
    console.log("Pestaña 'Config' no disponible en Google Sheets o formato incorrecto. Utilizando enlaces por defecto en app.js.");
  } finally {
    updateActionButtons();
  }
}


function updateActionButtons() {
  document.querySelectorAll('[data-link]').forEach(a => {
    const tipo = a.dataset.link;
    const url = tipo === 'maps' ? configLinks.google_maps_url
      : tipo === 'instagram' ? configLinks.instagram_url
      : configLinks.reviews_url;
    if (url) a.href = url;
  });
}

// --- ESTADO ABIERTO / CERRADO (luz verde o roja) Y HORARIOS ---
const NOMBRES_DIA = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];

function aMinutos(hora) {
  const [h, m] = hora.split(':').map(Number);
  return h * 60 + m;
}

// Horario de una fecha concreta: el del Sheet/respaldo o, los domingos de diciembre, el especial.
function scheduleFor(fecha) {
  const dia = fecha.getDay();
  if (openingHours[dia]) return openingHours[dia];
  if (dia === 0 && fecha.getMonth() === 11) return DOMINGO_DICIEMBRE;
  return null;
}

function checkOpenStatus(now = new Date()) {
  const actual = now.getHours() * 60 + now.getMinutes();
  const ayer = new Date(now);
  ayer.setDate(ayer.getDate() - 1);
  const horarioAyer = scheduleFor(ayer);
  const horarioHoy = scheduleFor(now);

  let isOpen = false;
  let until = '';

  // El turno de ayer puede cruzar la medianoche (abre 16:00, cierra 02:00) y seguir abierto de madrugada
  if (horarioAyer && aMinutos(horarioAyer.close) < aMinutos(horarioAyer.open) && actual < aMinutos(horarioAyer.close)) {
    isOpen = true;
    until = horarioAyer.close;
  }

  if (!isOpen && horarioHoy) {
    const abre = aMinutos(horarioHoy.open);
    const cierra = aMinutos(horarioHoy.close);
    const dentro = cierra > abre ? (actual >= abre && actual < cierra) : actual >= abre;
    if (dentro) {
      isOpen = true;
      until = horarioHoy.close;
    }
  }

  let next = '';
  if (!isOpen) {
    if (horarioHoy && actual < aMinutos(horarioHoy.open)) {
      next = `Abrimos hoy a las ${horarioHoy.open}`;
    } else {
      for (let i = 1; i <= 7; i++) {
        const fecha = new Date(now);
        fecha.setDate(fecha.getDate() + i);
        const horario = scheduleFor(fecha);
        if (horario) {
          const cuando = i === 1 ? 'mañana' : `el ${NOMBRES_DIA[fecha.getDay()]}`;
          next = `Abrimos ${cuando} a las ${horario.open}`;
          break;
        }
      }
    }
  }
  return { isOpen, until, next };
}

function initStatusWidget() {
  const widget = document.getElementById('status-widget');
  if (widget) {
    const { isOpen, until, next } = checkOpenStatus();
    widget.className = `status ${isOpen ? 'open' : 'closed'}`;
    widget.querySelector('.word').textContent = isOpen ? 'Abierto' : 'Cerrado';
    widget.querySelector('.sub').textContent = isOpen ? `hasta las ${until}` : (next || 'por ahora');
  }
  renderHorarios();
}

// Lista de horarios agrupando días seguidos con el mismo horario ("Lunes a jueves", "Viernes y sábado"...)
function renderHorarios(now = new Date()) {
  const orden = [1, 2, 3, 4, 5, 6, 0];
  const dias = orden.map(d => {
    const horario = openingHours[d];
    if (horario) return { d, valor: `${horario.open} a ${horario.close}` };
    if (d === 0 && now.getMonth() === 11) {
      return { d, valor: TEXTO_DOMINGO_DICIEMBRE, especial: true, extra: `${DOMINGO_DICIEMBRE.open} a ${DOMINGO_DICIEMBRE.close}` };
    }
    return { d, valor: 'Cerrado' };
  });

  const grupos = [];
  dias.forEach(dia => {
    const ultimo = grupos[grupos.length - 1];
    if (ultimo && !dia.especial && !ultimo.especial && ultimo.valor === dia.valor) ultimo.dias.push(dia.d);
    else grupos.push({ dias: [dia.d], valor: dia.valor, especial: dia.especial, extra: dia.extra });
  });

  const nombre = d => NOMBRES_DIA[d].charAt(0).toUpperCase() + NOMBRES_DIA[d].slice(1);
  const etiqueta = g => {
    if (g.dias.length === 1) return nombre(g.dias[0]);
    const primero = nombre(g.dias[0]);
    const ultimo = NOMBRES_DIA[g.dias[g.dias.length - 1]];
    return g.dias.length === 2 ? `${primero} y ${ultimo}` : `${primero} a ${ultimo}`;
  };

  const html = grupos.map(g =>
    `<dt>${escapeHTML(etiqueta(g))}</dt><dd${g.especial ? ' class="special"' : ''}>${escapeHTML(g.valor)}${g.extra ? `<small>${escapeHTML(g.extra)}</small>` : ''}</dd>`
  ).join('');
  ['hours-hero', 'hours-foot'].forEach(id => {
    const el = document.getElementById(id);
    if (el) el.innerHTML = html;
  });
}

