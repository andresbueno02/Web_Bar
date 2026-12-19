/**
 * Backend de pedidos de Atlantida Cafe.
 *
 * Recibe el pedido hecho desde la web (POST con JSON) y lo publica
 * automáticamente en el grupo de Telegram del bar. La misma URL también
 * recibe los toques del botón "Marcar como hecho" (webhook del bot).
 *
 * DESPLIEGUE:
 * 1. Crea un proyecto nuevo en https://script.google.com y pega este archivo como Code.gs.
 * 2. Menú "Configuración del proyecto" > "Propiedades del script" > añade:
 *      BOT_TOKEN     = token que te da @BotFather al crear el bot
 *      CHAT_ID       = id del grupo de Telegram donde debe publicar (el bot debe estar añadido al grupo)
 *      ORDERS_TOKEN  = el mismo valor que ORDERS_TOKEN en app.js (Web_Bar), para que este
 *                      script rechace cualquier pedido que no venga de la web oficial.
 * 3. Implementar > Nueva implementación > Aplicación web:
 *      Ejecutar como: Yo
 *      Quién tiene acceso: Cualquier usuario
 * 4. Copia la URL de la implementación y ponla en ORDERS_ENDPOINT dentro de app.js (Web_Bar).
 * 5. Registra esa misma URL como webhook del bot (una sola vez), visitando en el navegador:
 *      https://api.telegram.org/bot<TOKEN>/setWebhook?url=<URL_DEL_WEB_APP>
 *    Esto hace que Telegram reenvíe aquí los toques del botón "Marcar como hecho".
 *
 * El token y el chat id NUNCA se escriben aquí en texto plano ni en el código de la web:
 * viven solo en las Propiedades del script, fuera del control de versiones.
 */

const MAX_ITEMS = 30;
const MAX_CANTIDAD = 20;
const MAX_NOTAS_LENGTH = 300;

function doPost(e) {
  try {
    const payload = JSON.parse(e.postData.contents);

    // Los toques de botón que llegan vía webhook de Telegram traen "callback_query";
    // los pedidos que manda la web nunca tienen esa clave.
    if (payload && payload.callback_query) {
      handleCallbackQuery(payload);
      return jsonResponse({ ok: true });
    }

    // App de camareros (PWA /comandas/): todas sus peticiones llevan "action" y "pin".
    // Los pedidos de la web de clientes nunca llevan "action", asi que siguen el camino de abajo intacto.
    if (payload && payload.action) {
      return jsonResponse(handleStaff_(payload));
    }

    const pedido = validarPedido(payload);
    enviarATelegram(formatearMensaje(pedido));
    return jsonResponse({ ok: true });
  } catch (err) {
    return jsonResponse({ ok: false, error: String(err) });
  }
}

// Valida y normaliza el payload recibido. Lanza un error descriptivo si algo no cuadra,
// para no publicar nunca en Telegram un pedido corrupto o potencialmente abusivo.
function validarPedido(payload) {
  // Solo acepta pedidos que traigan el token compartido con app.js: evita que alguien
  // copie la URL pública del endpoint (visible en el JS del navegador) y la use para
  // floodear el grupo de Telegram del bar sin pasar por la web.
  const tokenEsperado = getScriptProperty_('ORDERS_TOKEN');
  const tokenRecibido = String(payload && payload.token || '');
  if (tokenRecibido !== tokenEsperado) throw new Error('No autorizado.');

  const mesa = String(payload && payload.mesa || '').trim();
  if (!mesa) throw new Error('Falta el número de mesa.');
  if (mesa.length > 40) throw new Error('Mesa inválida.');

  const itemsRaw = Array.isArray(payload && payload.items) ? payload.items : [];
  if (itemsRaw.length === 0) throw new Error('El pedido no tiene productos.');
  if (itemsRaw.length > MAX_ITEMS) throw new Error('Demasiadas líneas en el pedido.');

  const items = itemsRaw.map(function (raw) {
    const producto = String(raw && raw.producto || '').trim();
    const cantidad = parseInt(raw && raw.cantidad, 10);
    const opcion = String(raw && raw.opcion || '').trim();

    if (!producto || producto.length > 120) throw new Error('Producto inválido.');
    if (!Number.isInteger(cantidad) || cantidad <= 0 || cantidad > MAX_CANTIDAD) {
      throw new Error('Cantidad inválida para "' + producto + '".');
    }
    if (opcion.length > 80) throw new Error('Opción inválida.');

    return { producto: producto, cantidad: cantidad, opcion: opcion };
  });

  const notas = String(payload && payload.notas || '').trim().slice(0, MAX_NOTAS_LENGTH);

  return { mesa: mesa, items: items, notas: notas };
}

function formatearMensaje(pedido) {
  const lineas = pedido.items.map(function (item) {
    const opcionTxt = item.opcion ? ' (' + item.opcion + ')' : '';
    return '• ' + item.cantidad + 'x ' + item.producto + opcionTxt;
  });

  let mensaje = '🛎️ Nuevo pedido — Mesa ' + pedido.mesa + '\n\n' + lineas.join('\n');
  if (pedido.notas) {
    mensaje += '\n\n📝 Notas: ' + pedido.notas;
  }
  return mensaje;
}

function enviarATelegram(texto) {
  const chatId = getScriptProperty_('CHAT_ID');

  const reply_markup = {
    inline_keyboard: [[{ text: '✅ Marcar como hecho', callback_data: 'done' }]]
  };

  llamarTelegram_('sendMessage', {
    chat_id: chatId,
    text: texto,
    reply_markup: reply_markup
  });
}

// Se ejecuta cuando alguien del equipo pulsa "✅ Marcar como hecho" en el grupo.
// El mensaje original NUNCA se borra ni se reemplaza: solo se le antepone el
// prefijo "✅ COMPLETADO" y se quita el botón, para poder seguir leyendo y
// apuntando el pedido completo (mesa, productos, notas) después de marcarlo.
function handleCallbackQuery(update) {
  const callback = update.callback_query;
  const chatId = callback.message.chat.id;
  const messageId = callback.message.message_id;
  const textoOriginal = callback.message.text || '';

  // Las comandas de la app de camareros llevan "done:<id>": ademas de editar el mensaje,
  // se marca la comanda como "lista" para que los camareros la vean en sus moviles.
  const data = String(callback.data || '');
  if (data.indexOf('done:') === 0) {
    try { marcarListaComanda_(data.slice(5)); } catch (err) { /* no impide editar el mensaje */ }
  }

  if (textoOriginal.indexOf('✅ COMPLETADO') !== 0) {
    llamarTelegram_('editMessageText', {
      chat_id: chatId,
      message_id: messageId,
      text: '✅ COMPLETADO\n\n' + textoOriginal,
      reply_markup: { inline_keyboard: [] }
    });
  }

  // Obligatorio: si no se llama, el móvil de quien pulsó se queda con el
  // icono de "cargando" en el botón indefinidamente.
  llamarTelegram_('answerCallbackQuery', { callback_query_id: callback.id });
}

function getScriptProperty_(name) {
  const value = PropertiesService.getScriptProperties().getProperty(name);
  if (!value) throw new Error('Falta la propiedad del script "' + name + '".');
  return value;
}

function llamarTelegram_(metodo, body) {
  const token = getScriptProperty_('BOT_TOKEN');
  const url = 'https://api.telegram.org/bot' + token + '/' + metodo;
  const response = UrlFetchApp.fetch(url, {
    method: 'post',
    contentType: 'application/json',
    payload: JSON.stringify(body),
    muteHttpExceptions: true
  });

  const status = response.getResponseCode();
  if (status < 200 || status >= 300) {
    throw new Error('Telegram (' + metodo + ') respondió ' + status + ': ' + response.getContentText());
  }
  return response;
}

function jsonResponse(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}

// Comprobación rápida de que la implementación en vivo está actualizada
// (visitar la URL del Web App directamente en el navegador hace GET, no POST).
function doGet(e) {
  return ContentService.createTextOutput('VERSION-CON-BOTON-OK - ' + new Date());
}

/* ==========================================================================
 * APP DE CAMAREROS (PWA /comandas/)
 *
 * Propiedades de script adicionales (Configuracion del proyecto > Propiedades del script):
 *   STAFF_PIN       = PIN comun del equipo (4-6 cifras).
 *   CARTA_SHEET_ID  = ID del Google Sheet EDITABLE de la carta (el que aparece en su URL de edicion,
 *                     NO el ID "2PACX..." de la version publicada). Aqui se escribe la columna Disponible.
 *   COMANDAS_SHEET_ID (opcional) = se crea solo la primera vez: una hoja privada aparte, para que las
 *                     comandas no queden dentro del documento publicado de la carta.
 *
 * Acciones (POST JSON con "action" y "pin"):
 *   state          -> { ok, now, agotados: [ids], comandas: [...] }
 *   comanda        -> crea una comanda (idempotente por "id") y la envia a Telegram
 *   servir         -> estado "servida"
 *   liberar        -> cierra las comandas de una mesa
 *   disponibilidad -> escribe Disponible (vacio = disponible, "no" = agotado) en la carta
 *   producto       -> añade un producto nuevo a la carta (nombre, precio, categoria, con refresco)
 *   stock_alta     -> añade un producto al almacen (nombre, cantidad, unidad, categoria opcional)
 *   stock_ideal    -> fija el stock ideal de un producto (vacio = sin stock ideal); la app calcula la lista de la compra
 *   stock_editar   -> corrige el nombre y la unidad de un producto del almacen
 *   stock_categoria-> cambia la categoria de un producto del almacen (vacia = sin categoria)
 *   stock_ajuste   -> suma o resta (delta, p.ej. -1) a la cantidad de un producto del almacen; nunca baja de 0
 *   stock_fijar    -> pone una cantidad exacta
 *   stock_borrar   -> elimina un producto del almacen
 * Cada comanda cuenta, por refresco (campo "mixer" de la linea), cuantas veces se pide con una copa: pestaña "UsoRefrescos"
 * de la hoja privada. Viaja en "state" como refrescos: { nombre: veces } y la app lo usa para ordenar los refrescos.
 * El almacen vive en la pestaña "Almacen" de la hoja privada de comandas (se crea sola) y viaja en "state".
 * ========================================================================== */

const CARTA_GID = 1419609544;
const COMANDAS_TAB = 'Comandas';
const COMANDAS_HEADERS = ['id', 'ts', 'mesa', 'camarero', 'items', 'estado', 'servidoPor', 'servidoTs', 'tgMessageId'];
const ALMACEN_TAB = 'Almacen';
const ALMACEN_HEADERS = ['id', 'nombre', 'cantidad', 'unidad', 'categoria', 'ideal'];
const USO_TAB = 'UsoRefrescos';
const USO_MAX_FILAS = 120;
const STOCK_MAX_CANTIDAD = 99999;
const STOCK_MAX_PRODUCTOS = 300;
const COMANDA_MAX_EDAD_MS = 18 * 60 * 60 * 1000;
const COMANDA_MAX_FILAS_ESTADO = 400;
const MAX_ITEMS_COMANDA = 40;
const MAX_FALLOS_PIN = 30;

// Ejecutar a mano desde el editor (seleccionar "probarConfiguracion" y pulsar Ejecutar) tras pegar el codigo.
// La primera vez Google pide los permisos de Hojas de calculo; despues comprueba que la configuracion es correcta.
function probarConfiguracion() {
  getScriptProperty_('STAFF_PIN');
  const carta = cartaSheet_();
  const productos = Math.max(0, carta.getLastRow() - 1);
  const agot = agotados_();
  const comandas = comandasSheet_();
  Logger.log('TODO OK. Carta: ' + productos + ' productos, ' + agot.length + ' agotados. ' +
    'Hoja privada de comandas: ' + comandas.getParent().getUrl());
}

function handleStaff_(p) {
  try {
    checkPin_(p.pin);
    switch (String(p.action)) {
      case 'state': return estadoCompleto_();
      case 'comanda': return crearComanda_(p);
      case 'servir': return cambiarEstado_(p.id, 'servida', p.camarero);
      case 'liberar': return liberarMesa_(p.mesa);
      case 'disponibilidad': return setDisponibilidad_(p.productoId, p.disponible);
      case 'producto': return crearProducto_(p);
      case 'stock_alta': return stockAlta_(p);
      case 'stock_ajuste': return stockAjuste_(p.id, p.delta);
      case 'stock_ideal': return stockIdeal_(p.id, p.ideal);
      case 'stock_editar': return stockEditar_(p.id, p.nombre, p.unidad);
      case 'stock_categoria': return stockCategoria_(p.id, p.categoria);
      case 'stock_fijar': return stockFijar_(p.id, p.cantidad);
      case 'stock_borrar': return stockBorrar_(p.id);
      default: throw new Error('Accion desconocida.');
    }
  } catch (err) {
    return { ok: false, error: String(err && err.message ? err.message : err) };
  }
}

function checkPin_(pin) {
  const cache = CacheService.getScriptCache();
  const fallos = parseInt(cache.get('pinfail') || '0', 10);
  if (fallos >= MAX_FALLOS_PIN) throw new Error('Demasiados intentos. Espera unos minutos.');
  if (String(pin || '') !== getScriptProperty_('STAFF_PIN')) {
    cache.put('pinfail', String(fallos + 1), 600);
    throw new Error('PIN incorrecto.');
  }
}

function conCerrojo_(fn) {
  const lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try { return fn(); } finally { lock.releaseLock(); }
}

function cartaSheet_() {
  const ss = SpreadsheetApp.openById(getScriptProperty_('CARTA_SHEET_ID'));
  const hoja = ss.getSheets().filter(function (s) { return s.getSheetId() === CARTA_GID; })[0];
  if (!hoja) throw new Error('No se encuentra la pestana de la carta.');
  return hoja;
}

function comandasSheet_() {
  const props = PropertiesService.getScriptProperties();
  let id = props.getProperty('COMANDAS_SHEET_ID');
  let ss;
  if (id) {
    ss = SpreadsheetApp.openById(id);
  } else {
    ss = SpreadsheetApp.create('Atlantida - comandas (privado, no publicar)');
    props.setProperty('COMANDAS_SHEET_ID', ss.getId());
  }
  let hoja = ss.getSheetByName(COMANDAS_TAB);
  if (!hoja) {
    hoja = ss.getSheets()[0];
    hoja.setName(COMANDAS_TAB);
    hoja.appendRow(COMANDAS_HEADERS);
    hoja.setFrozenRows(1);
  }
  return hoja;
}

function almacenSheet_() {
  const ss = comandasSheet_().getParent();
  let hoja = ss.getSheetByName(ALMACEN_TAB);
  if (!hoja) {
    hoja = ss.insertSheet(ALMACEN_TAB);
    hoja.appendRow(ALMACEN_HEADERS);
    hoja.setFrozenRows(1);
  } else if (String(hoja.getRange(1, ALMACEN_HEADERS.length).getValue()) !== ALMACEN_HEADERS[ALMACEN_HEADERS.length - 1]) {
    hoja.getRange(1, 1, 1, ALMACEN_HEADERS.length).setValues([ALMACEN_HEADERS]);   // hoja creada antes de las columnas nuevas
  }
  return hoja;
}

function usoSheet_() {
  const ss = comandasSheet_().getParent();
  let hoja = ss.getSheetByName(USO_TAB);
  if (!hoja) {
    hoja = ss.insertSheet(USO_TAB);
    hoja.appendRow(['nombre', 'veces']);
    hoja.setFrozenRows(1);
  }
  return hoja;
}

function leerUso_() {
  const hoja = usoSheet_();
  const ultima = hoja.getLastRow();
  const uso = {};
  if (ultima < 2) return uso;
  hoja.getRange(2, 1, ultima - 1, 2).getValues().forEach(function (f) {
    if (String(f[0])) uso[String(f[0])] = Number(f[1]) || 0;
  });
  return uso;
}

// Suma a la cuenta de cada refresco lo pedido en una comanda nueva. Un fallo aqui nunca debe impedir la comanda.
function sumarUso_(items) {
  const nuevos = {};
  items.forEach(function (it) { if (it.mixer) nuevos[it.mixer] = (nuevos[it.mixer] || 0) + it.cantidad; });
  const nombres = Object.keys(nuevos);
  if (!nombres.length) return;
  const hoja = usoSheet_();
  const ultima = hoja.getLastRow();
  const filas = ultima < 2 ? [] : hoja.getRange(2, 1, ultima - 1, 2).getValues();
  nombres.forEach(function (n) {
    let i = -1;
    for (let k = 0; k < filas.length; k++) if (String(filas[k][0]) === n) { i = k; break; }
    if (i > -1) filas[i][1] = (Number(filas[i][1]) || 0) + nuevos[n];
    else if (filas.length < USO_MAX_FILAS) filas.push([n, nuevos[n]]);
  });
  if (filas.length) hoja.getRange(2, 1, filas.length, 2).setValues(filas);
}

function leerAlmacen_() {
  const hoja = almacenSheet_();
  const ultima = hoja.getLastRow();
  if (ultima < 2) return [];
  return hoja.getRange(2, 1, ultima - 1, ALMACEN_HEADERS.length).getValues()
    .filter(function (f) { return String(f[0]) !== ''; })
    .map(function (f) { return { id: String(f[0]), nombre: String(f[1]), cantidad: Number(f[2]) || 0, unidad: String(f[3]), categoria: String(f[4] || ''), ideal: f[5] === '' || f[5] === null ? null : Number(f[5]) }; });
}

function cantidadStock_(valor) {
  const n = Number(valor);
  if (!isFinite(n) || n < 0 || Math.floor(n) !== n || n > STOCK_MAX_CANTIDAD) throw new Error('Cantidad no valida (numero entero entre 0 y ' + STOCK_MAX_CANTIDAD + ').');
  return n;
}

// Devuelve el numero de fila (1-based) del producto del almacen, o lanza error.
function filaStock_(hoja, id) {
  const ids = hoja.getLastRow() < 2 ? [] : hoja.getRange(2, 1, hoja.getLastRow() - 1, 1).getValues();
  for (let i = 0; i < ids.length; i++) if (String(ids[i][0]) === id) return i + 2;
  throw new Error('Ese producto ya no esta en el almacen.');
}

function idStock_(id) {
  const s = String(id || '').trim();
  if (!/^[A-Za-z0-9_-]{1,20}$/.test(s)) throw new Error('Producto invalido.');
  return s;
}

function stockAlta_(p) {
  const nombre = limpiarTexto_(p.nombre, 60);
  const unidad = limpiarTexto_(p.unidad, 20);
  if (!nombre) throw new Error('Falta el nombre.');
  if (!unidad) throw new Error('Falta la unidad (cajas, unidades...).');
  if (/^[=+\-@]/.test(nombre) || /^[=+\-@]/.test(unidad)) throw new Error('El nombre y la unidad no pueden empezar por = + - @.');
  let categoria = limpiarTexto_(p.categoria, 30);
  if (/^[=+\-@]/.test(categoria)) throw new Error('La categoria no puede empezar por = + - @.');
  const ideal = idealStock_(p.ideal);
  const cantidad = cantidadStock_(p.cantidad === '' || p.cantidad === undefined ? 0 : p.cantidad);
  return conCerrojo_(function () {
    const hoja = almacenSheet_();
    const actuales = leerAlmacen_();
    categoria = categoriaStock_(actuales, categoria);
    if (actuales.length >= STOCK_MAX_PRODUCTOS) throw new Error('Demasiados productos en el almacen.');
    if (actuales.some(function (x) { return normTexto_(x.nombre) === normTexto_(nombre); })) throw new Error('Ya existe "' + nombre + '" en el almacen.');
    const id = 's' + Utilities.getUuid().replace(/-/g, '').slice(0, 8);
    hoja.appendRow([id, nombre, cantidad, unidad, categoria, ideal]);
    SpreadsheetApp.flush();
    return { ok: true, almacen: leerAlmacen_() };
  });
}

// Si la categoria ya existe (sin tildes ni mayusculas) se usa su nombre exacto: nunca "ron" al lado de "Ron".
function categoriaStock_(actuales, categoria) {
  const k = normTexto_(categoria);
  for (let i = 0; i < actuales.length; i++) if (actuales[i].categoria && normTexto_(actuales[i].categoria) === k) return actuales[i].categoria;
  return categoria;
}

// Vacio / null = sin stock ideal (el producto no sale en la lista de la compra).
function idealStock_(valor) {
  return valor === '' || valor === null || valor === undefined ? '' : cantidadStock_(valor);
}

function stockIdeal_(id, ideal) {
  id = idStock_(id);
  const n = idealStock_(ideal);
  return conCerrojo_(function () {
    const hoja = almacenSheet_();
    hoja.getRange(filaStock_(hoja, id), 6).setValue(n);
    SpreadsheetApp.flush();
    return { ok: true, almacen: leerAlmacen_() };
  });
}

function stockEditar_(id, nombre, unidad) {
  id = idStock_(id);
  nombre = limpiarTexto_(nombre, 60);
  unidad = limpiarTexto_(unidad, 20);
  if (!nombre) throw new Error('Falta el nombre.');
  if (!unidad) throw new Error('Falta la unidad.');
  if (/^[=+\-@]/.test(nombre) || /^[=+\-@]/.test(unidad)) throw new Error('El nombre y la unidad no pueden empezar por = + - @.');
  return conCerrojo_(function () {
    const hoja = almacenSheet_();
    const fila = filaStock_(hoja, id);
    if (leerAlmacen_().some(function (x) { return x.id !== id && normTexto_(x.nombre) === normTexto_(nombre); })) throw new Error('Ya existe "' + nombre + '" en el almacen.');
    hoja.getRange(fila, 2).setValue(nombre);
    hoja.getRange(fila, 4).setValue(unidad);
    SpreadsheetApp.flush();
    return { ok: true, almacen: leerAlmacen_() };
  });
}

function stockCategoria_(id, categoria) {
  id = idStock_(id);
  const cat = limpiarTexto_(categoria, 30);
  if (/^[=+\-@]/.test(cat)) throw new Error('La categoria no puede empezar por = + - @.');
  return conCerrojo_(function () {
    const hoja = almacenSheet_();
    const fila = filaStock_(hoja, id);
    hoja.getRange(fila, 5).setValue(categoriaStock_(leerAlmacen_(), cat));
    SpreadsheetApp.flush();
    return { ok: true, almacen: leerAlmacen_() };
  });
}

function stockAjuste_(id, delta) {
  id = idStock_(id);
  const d = Number(delta);
  if (!isFinite(d) || Math.floor(d) !== d || Math.abs(d) > 1000) throw new Error('Cambio no valido.');
  return conCerrojo_(function () {
    const hoja = almacenSheet_();
    const fila = filaStock_(hoja, id);
    const actual = Number(hoja.getRange(fila, 3).getValue()) || 0;
    hoja.getRange(fila, 3).setValue(Math.min(STOCK_MAX_CANTIDAD, Math.max(0, actual + d)));
    SpreadsheetApp.flush();
    return { ok: true, almacen: leerAlmacen_() };
  });
}

function stockFijar_(id, cantidad) {
  id = idStock_(id);
  const n = cantidadStock_(cantidad);
  return conCerrojo_(function () {
    const hoja = almacenSheet_();
    hoja.getRange(filaStock_(hoja, id), 3).setValue(n);
    SpreadsheetApp.flush();
    return { ok: true, almacen: leerAlmacen_() };
  });
}

function stockBorrar_(id) {
  id = idStock_(id);
  return conCerrojo_(function () {
    const hoja = almacenSheet_();
    hoja.deleteRow(filaStock_(hoja, id));
    SpreadsheetApp.flush();
    return { ok: true, almacen: leerAlmacen_() };
  });
}

function esAgotado_(valor) {
  const v = String(valor === null || valor === undefined ? '' : valor).trim().toLowerCase();
  return v === 'no' || v === 'false' || v === '0';
}

function indicesCarta_(cabecera) {
  const h = cabecera.map(function (x) { return String(x).trim().toLowerCase(); });
  const id = h.indexOf('id');
  const disp = h.indexOf('disponible');
  if (id === -1 || disp === -1) throw new Error('La carta necesita las columnas "id" y "Disponible".');
  return { id: id, disp: disp };
}

function agotados_() {
  const valores = cartaSheet_().getDataRange().getValues();
  if (valores.length < 2) return [];
  const idx = indicesCarta_(valores[0]);
  const lista = [];
  for (let i = 1; i < valores.length; i++) {
    const id = String(valores[i][idx.id]).trim();
    if (id && esAgotado_(valores[i][idx.disp])) lista.push(id);
  }
  return lista;
}

// Lee la carta una sola vez: ids agotados y categorias en el orden de la hoja.
function datosCarta_() {
  const valores = cartaSheet_().getDataRange().getValues();
  const agotados = [];
  const categorias = [];
  if (valores.length < 2) return { agotados: agotados, categorias: categorias };
  const h = valores[0].map(function (x) { return String(x).trim().toLowerCase(); });
  const iId = h.indexOf('id'), iDisp = h.indexOf('disponible'), iCat = h.indexOf('categoria');
  for (let i = 1; i < valores.length; i++) {
    const id = iId > -1 ? String(valores[i][iId]).trim() : '';
    if (id && iDisp > -1 && esAgotado_(valores[i][iDisp])) agotados.push(id);
    const cat = iCat > -1 ? String(valores[i][iCat]).trim() : '';
    if (cat && categorias.indexOf(cat) === -1) categorias.push(cat);
  }
  return { agotados: agotados, categorias: categorias };
}

function normTexto_(s) {
  return String(s === null || s === undefined ? '' : s).normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .toLowerCase().replace(/\s+/g, ' ').trim();
}

function limpiarTexto_(s, max) {
  return String(s === null || s === undefined ? '' : s).replace(/[\u0000-\u001f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max);
}

function parsePrecio_(valor) {
  const t = String(valor === null || valor === undefined ? '' : valor).replace(',', '.').trim();
  if (!/^\d{1,2}(\.\d{1,2})?$/.test(t) || parseFloat(t) <= 0) throw new Error('Precio no valido (ejemplo: 2,50).');
  return Math.round(parseFloat(t) * 100) / 100;
}

// Añade un producto a la carta. La categoria se compara sin tildes ni mayusculas con las que ya existen
// y, si coincide, se usa el nombre exacto de la hoja: nunca se crea "cervezas" al lado de "Cerveza".
function crearProducto_(p) {
  const nombre = limpiarTexto_(p.nombre, 60);
  if (!nombre) throw new Error('Falta el nombre.');
  let categoria = limpiarTexto_(p.categoria, 30);
  if (!categoria) throw new Error('Falta la categoria.');
  // Un texto que empieza por = + - @ lo interpretaria Sheets como formula
  if (/^[=+\-@]/.test(nombre) || /^[=+\-@]/.test(categoria)) throw new Error('El nombre y la categoria no pueden empezar por = + - @.');
  const precio = parsePrecio_(p.precio);
  const conRefresco = p.conRefresco === true || p.conRefresco === 'true';

  return conCerrojo_(function () {
    const hoja = cartaSheet_();
    const valores = hoja.getDataRange().getValues();
    const h = valores[0].map(function (x) { return String(x).trim().toLowerCase(); });
    const col = function (n) { const i = h.indexOf(n); if (i === -1) throw new Error('A la carta le falta la columna "' + n + '".'); return i; };
    const iNombre = col('producto'), iPrecio = col('precio'), iCat = col('categoria'), iCustom = col('personalizable'), iId = col('id');

    let maxId = 0;
    let categoriaExacta = null;
    for (let i = 1; i < valores.length; i++) {
      const fila = valores[i];
      const m = /^p(\d+)$/.exec(String(fila[iId]).trim());
      if (m) maxId = Math.max(maxId, parseInt(m[1], 10));
      const cat = String(fila[iCat]).trim();
      if (cat && normTexto_(cat) === normTexto_(categoria) && !categoriaExacta) categoriaExacta = cat;
    }
    if (categoriaExacta) categoria = categoriaExacta;
    for (let i = 1; i < valores.length; i++) {
      if (normTexto_(valores[i][iNombre]) === normTexto_(nombre) && normTexto_(valores[i][iCat]) === normTexto_(categoria)) {
        throw new Error('Ya existe "' + String(valores[i][iNombre]).trim() + '" en ' + categoria + '.');
      }
    }

    const id = 'p' + String(maxId + 1).padStart(3, '0');
    const fila = new Array(h.length).fill('');
    fila[iNombre] = nombre;
    fila[iPrecio] = precio;
    fila[iCat] = categoria;
    fila[iCustom] = conRefresco ? 'Refrescos' : '';
    fila[iId] = id;
    hoja.getRange(hoja.getLastRow() + 1, 1, 1, h.length).setValues([fila]);
    SpreadsheetApp.flush();
    return { ok: true, producto: { id: id, nombre: nombre, precio: precio, categoria: categoria, custom: conRefresco ? 'Refrescos' : '' }, categoriaNueva: !categoriaExacta };
  });
}

function setDisponibilidad_(productoId, disponible) {
  const id = String(productoId || '').trim();
  if (!/^[A-Za-z0-9_-]{1,20}$/.test(id)) throw new Error('Producto invalido.');
  return conCerrojo_(function () {
    const hoja = cartaSheet_();
    const valores = hoja.getDataRange().getValues();
    const idx = indicesCarta_(valores[0]);
    for (let i = 1; i < valores.length; i++) {
      if (String(valores[i][idx.id]).trim() === id) {
        // Vacio = disponible (como esta hoy la carta); "no" = agotado.
        hoja.getRange(i + 1, idx.disp + 1).setValue(disponible === true || disponible === 'true' ? '' : 'no');
        SpreadsheetApp.flush();
        return { ok: true, agotados: agotados_() };
      }
    }
    throw new Error('Producto no encontrado en la carta.');
  });
}

function filaComanda_(fila) {
  let items = [];
  try { items = JSON.parse(fila[4]); } catch (err) { items = []; }
  return {
    id: String(fila[0]),
    ts: Number(fila[1]),
    mesa: String(fila[2]),
    camarero: String(fila[3]),
    items: items,
    estado: String(fila[5]),
    servidoPor: String(fila[6] || ''),
    servidoTs: fila[7] ? Number(fila[7]) : null
  };
}

function estadoCompleto_() {
  const hoja = comandasSheet_();
  const ultima = hoja.getLastRow();
  const comandas = [];
  if (ultima >= 2) {
    const desde = Math.max(2, ultima - COMANDA_MAX_FILAS_ESTADO + 1);
    const filas = hoja.getRange(desde, 1, ultima - desde + 1, COMANDAS_HEADERS.length).getValues();
    const limite = Date.now() - COMANDA_MAX_EDAD_MS;
    filas.forEach(function (f) {
      if (String(f[5]) !== 'cerrada' && Number(f[1]) >= limite) comandas.push(filaComanda_(f));
    });
  }
  const carta = datosCarta_();
  return { ok: true, now: Date.now(), agotados: carta.agotados, categorias: carta.categorias, comandas: comandas, almacen: leerAlmacen_(), refrescos: leerUso_() };
}

function validarComanda_(p) {
  const id = String(p.id || '');
  if (!/^[A-Za-z0-9_-]{6,40}$/.test(id)) throw new Error('Id de comanda invalido.');
  const mesa = String(p.mesa === undefined || p.mesa === null ? '' : p.mesa).trim();
  if (!mesa || mesa.length > 20) throw new Error('Mesa invalida.');
  const camarero = String(p.camarero || '').trim().slice(0, 30);
  if (!camarero) throw new Error('Falta el camarero.');
  const crudos = Array.isArray(p.items) ? p.items : [];
  if (crudos.length === 0) throw new Error('La comanda no tiene productos.');
  if (crudos.length > MAX_ITEMS_COMANDA) throw new Error('Demasiadas lineas.');
  const items = crudos.map(function (raw) {
    const producto = String(raw && raw.producto || '').trim();
    const cantidad = parseInt(raw && raw.cantidad, 10);
    const opcion = String(raw && raw.opcion || '').trim();
    const nota = String(raw && raw.nota || '').trim();
    if (!producto || producto.length > 120) throw new Error('Producto invalido.');
    if (!Number.isInteger(cantidad) || cantidad <= 0 || cantidad > MAX_CANTIDAD) throw new Error('Cantidad invalida para "' + producto + '".');
    if (opcion.length > 80 || nota.length > 80) throw new Error('Opcion o nota demasiado larga.');
    let mixer = limpiarTexto_(raw && raw.mixer, 60);
    if (/^[=+\-@]/.test(mixer)) mixer = '';   // nunca se guarda un texto que Sheets leeria como formula
    return { producto: producto, cantidad: cantidad, opcion: opcion, nota: nota, mixer: mixer };
  });
  return { id: id, mesa: mesa, camarero: camarero, items: items };
}

function textoComanda_(c) {
  const lineas = c.items.map(function (it) {
    const extra = [it.opcion, it.nota].filter(function (x) { return x; }).join(' · ');
    return '• ' + it.cantidad + 'x ' + it.producto + (extra ? ' (' + extra + ')' : '');
  });
  return '🍺 Mesa ' + c.mesa + ' — ' + c.camarero + '\n\n' + lineas.join('\n');
}

function enviarComandaTelegram_(c) {
  const resp = llamarTelegram_('sendMessage', {
    chat_id: getScriptProperty_('CHAT_ID'),
    text: textoComanda_(c),
    reply_markup: { inline_keyboard: [[{ text: '✅ Marcar como hecho', callback_data: 'done:' + c.id }]] }
  });
  const cuerpo = JSON.parse(resp.getContentText());
  return cuerpo && cuerpo.result ? cuerpo.result.message_id : '';
}

function buscarFilaComanda_(hoja, id) {
  const ultima = hoja.getLastRow();
  if (ultima < 2) return 0;
  const ids = hoja.getRange(2, 1, ultima - 1, 1).getValues();
  for (let i = ids.length - 1; i >= 0; i--) {
    if (String(ids[i][0]) === id) return i + 2;
  }
  return 0;
}

function crearComanda_(p) {
  const c = validarComanda_(p);
  return conCerrojo_(function () {
    const hoja = comandasSheet_();
    let fila = buscarFilaComanda_(hoja, c.id);
    let duplicada = false;
    if (fila) {
      duplicada = true;
    } else {
      hoja.appendRow([c.id, Date.now(), c.mesa, c.camarero, JSON.stringify(c.items), 'pendiente', '', '', '']);
      fila = hoja.getLastRow();
      try { sumarUso_(c.items); } catch (err) { /* el recuento no es critico */ }
    }
    // Si Telegram falla, la comanda queda guardada sin tgMessageId; el reintento de la app
    // (mismo id) vuelve a intentar solo el aviso, sin duplicar la fila.
    const tg = hoja.getRange(fila, 9).getValue();
    if (!tg) {
      const messageId = enviarComandaTelegram_(c);
      hoja.getRange(fila, 9).setValue(messageId || 'enviado');
    }
    return { ok: true, duplicate: duplicada };
  });
}

function cambiarEstado_(id, estado, camarero) {
  const cid = String(id || '');
  return conCerrojo_(function () {
    const hoja = comandasSheet_();
    const fila = buscarFilaComanda_(hoja, cid);
    if (!fila) throw new Error('Comanda no encontrada.');
    hoja.getRange(fila, 6).setValue(estado);
    if (estado === 'servida') {
      hoja.getRange(fila, 7, 1, 2).setValues([[String(camarero || '').slice(0, 30), Date.now()]]);
    }
    return { ok: true };
  });
}

function marcarListaComanda_(id) {
  conCerrojo_(function () {
    const hoja = comandasSheet_();
    const fila = buscarFilaComanda_(hoja, String(id));
    if (fila && String(hoja.getRange(fila, 6).getValue()) === 'pendiente') {
      hoja.getRange(fila, 6).setValue('lista');
    }
  });
}

function liberarMesa_(mesa) {
  const m = String(mesa === undefined || mesa === null ? '' : mesa).trim();
  if (!m) throw new Error('Mesa invalida.');
  return conCerrojo_(function () {
    const hoja = comandasSheet_();
    const ultima = hoja.getLastRow();
    if (ultima >= 2) {
      const desde = Math.max(2, ultima - COMANDA_MAX_FILAS_ESTADO + 1);
      const rango = hoja.getRange(desde, 3, ultima - desde + 1, 4); // mesa..estado
      const vals = rango.getValues();
      vals.forEach(function (f) {
        if (String(f[0]) === m && String(f[3]) !== 'cerrada') f[3] = 'cerrada';
      });
      rango.setValues(vals);
    }
    return { ok: true };
  });
}
