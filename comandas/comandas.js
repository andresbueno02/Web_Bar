/* Marchando · app de comandas de Atlantida Cafe.
 * Estado compartido entre móviles vía Apps Script (Code.gs): comandas, estado de mesas y agotados.
 * Si no hay red, las comandas se guardan en una cola local y se reenvían solas (con id: sin duplicados). */
(function () {
  'use strict';
  var CFG = window.COMANDAS_CONFIG;

  /* ---------- utilidades ---------- */
  var $ = function (s) { return document.querySelector(s); };
  var esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
  var norm = function (s) { return String(s == null ? '' : s).trim().normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase(); };
  var hm = function (ts) { return new Date(ts).toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' }); };
  var eur = function (n) { return n.toFixed(2).replace('.', ',') + ' €'; };
  var uid = function () { return Date.now().toString(36) + Math.random().toString(36).slice(2, 8); };
  var LS = {
    get: function (k, d) { try { var v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } },
    set: function (k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* sin almacenamiento */ } },
    del: function (k) { try { localStorage.removeItem(k); } catch (e) { /* nada */ } }
  };

  /* ---------- estado ---------- */
  var cached = LS.get('cm_state', { comandas: [], agotados: [], almacen: [] });
  var S = {
    session: LS.get('cm_session', null),      // { pin, who }
    tab: 'mesas', mesa: null, cat: null, q: '',
    menu: [], cats: [], menuError: '',
    agotados: new Set(cached.agotados), synced: false,
    comandas: cached.comandas || [],
    stock: cached.almacen || [], stockPend: 0, sq: '', scat: '', szero: false,   // almacén: lista compartida, peticiones en vuelo, búsqueda
    sf: { name: '', qty: '0', ideal: '', unit: '', cat: '', newCat: '', err: '' }, sedit: { id: '', name: '', unit: '', ideal: '', val: '', cat: '', newCat: '', arm: false, err: '' },
    queue: LS.get('cm_queue', []),
    carts: LS.get('cm_carts', {}),
    online: true, lastSync: 0,
    sheet: null, opt: null, loginError: '', freeArm: false,
    aq: '', aonly: false, busy: {},
    add: { name: '', price: '', cat: '', newCat: '', ref: false, err: '' },   // formulario de «Añadir producto»
    catsServer: [],                    // categorías leídas en vivo de la hoja
    added: LS.get('cm_added', [])      // productos añadidos desde esta app que la hoja publicada aún no trae
  };
  var lastSig = '';

  /* ---------- API ---------- */
  function ApiError(kind, msg) { this.kind = kind; this.message = msg; }
  function api(action, data) {
    var ctrl = new AbortController();
    var timer = setTimeout(function () { ctrl.abort(); }, CFG.FETCH_TIMEOUT_MS);
    var body = Object.assign({ action: action, pin: (data && data.pin) || (S.session && S.session.pin) || '' }, data || {});
    return fetch(CFG.ENDPOINT, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(body), signal: ctrl.signal })
      .then(function (r) { if (!r.ok) throw new ApiError('net', 'HTTP ' + r.status); return r.json(); })
      .then(function (j) {
        if (j && j.ok === false) throw new ApiError(/PIN incorrecto|Demasiados intentos/.test(j.error || '') ? 'auth' : 'server', j.error || 'Error del servidor');
        return j;
      }, function (e) {
        if (e instanceof ApiError) throw e;
        throw new ApiError('net', e && e.name === 'AbortError' ? 'el servidor tardó más de ' + Math.round(CFG.FETCH_TIMEOUT_MS / 1000) + ' s en responder' : String(e && e.message || e));
      })
      .then(function (j) { clearTimeout(timer); return j; }, function (e) { clearTimeout(timer); throw e; });
  }

  /* ---------- carta (CSV publicado) ---------- */
  function parseCSV(t) {
    var lines = [], row = [''], q = false;
    for (var i = 0; i < t.length; i++) {
      var c = t[i], n = t[i + 1];
      if (c === '"') { if (q && n === '"') { row[row.length - 1] += '"'; i++; } else q = !q; }
      else if (c === ',' && !q) row.push('');
      else if ((c === '\r' || c === '\n') && !q) { if (c === '\r' && n === '\n') i++; lines.push(row); row = ['']; }
      else row[row.length - 1] += c;
    }
    if (row.length > 1 || row[0] !== '') lines.push(row);
    return lines;
  }
  function parseMenu(text) {
    var rows = parseCSV(text);
    if (rows.length < 2) return null;
    var h = rows[0].map(function (x) { return x.trim().toLowerCase(); });
    var ix = function (names) { for (var i = 0; i < h.length; i++) if (names.indexOf(h[i]) > -1) return i; return -1; };
    var iN = ix(['producto', 'nombre', 'name']), iP = ix(['precio', 'price']), iC = ix(['categoria', 'category']),
        iD = ix(['disponible', 'available']), iZ = ix(['personalizable', 'opciones_de', 'customizable']), iI = ix(['id']);
    var out = [];
    for (var r = 1; r < rows.length; r++) {
      var row = rows[r], name = iN > -1 ? (row[iN] || '').trim() : '';
      if (!name) continue;
      var disp = iD > -1 ? (row[iD] || '').trim().toLowerCase() : '';
      out.push({
        id: iI > -1 && (row[iI] || '').trim() ? row[iI].trim() : 'r' + r,
        name: name,
        price: parseFloat(((row[iP] || '0') + '').replace(',', '.').replace(/[^\d.]/g, '')) || 0,
        cat: iC > -1 && row[iC] ? row[iC].trim() : 'Otros',
        custom: iZ > -1 ? (row[iZ] || '').trim() : '',
        csvAvail: !(disp === 'no' || disp === 'false' || disp === '0')
      });
    }
    return out;
  }
  // La carta que lee la app sale de la hoja publicada, que tarda unos minutos en reflejar los cambios.
  // Los productos añadidos desde aquí se conservan en este móvil hasta que aparecen en esa hoja (o pasan 90 min).
  function mergeAdded(items) {
    var ahora = Date.now(), ids = {};
    items.forEach(function (it) { ids[it.id] = 1; });
    S.added = S.added.filter(function (a) { return !ids[a.id] && ahora - a.ts < 90 * 60 * 1000; });
    LS.set('cm_added', S.added);
    return items.concat(S.added.map(function (a) { return a.item; }));
  }
  var lastMenuLoad = Date.now();
  function extrasMenu() {
    var ex = CFG.EXTRAS_COMANDERO;
    if (!ex) return [];
    return ex.productos.map(function (p, i) {
      return { id: 'x' + (i + 1), name: p.nombre, price: 0, cat: ex.categoria, custom: '', csvAvail: true, extra: true, especificar: !!p.especificar };
    });
  }
  var esCategoriaExtra = function (c) { return !!CFG.EXTRAS_COMANDERO && norm(c) === norm(CFG.EXTRAS_COMANDERO.categoria); };
  function setMenu(items) {
    items = items.filter(function (it) { return !it.extra; }).concat(extrasMenu());   // los extras no se guardan en la caché de la carta
    S.menu = items;
    var seen = {}; S.cats = [];
    items.forEach(function (it) { if (!esOculta(it.cat) && !seen[it.cat]) { seen[it.cat] = 1; S.cats.push(it.cat); } });
    var orig = S.cats.slice();
    var ord = function (c) { var i = CFG.CAT_ORDER.indexOf(c); return i === -1 ? 999 + orig.indexOf(c) : i; };
    S.cats.sort(function (a, b) { return ord(a) - ord(b); });
    if (!S.cat || S.cats.indexOf(S.cat) === -1) S.cat = S.cats[0] || null;
  }
  function loadMenu() {
    lastMenuLoad = Date.now();
    var cache = LS.get('cm_carta', null);
    if (cache && cache.length) setMenu(mergeAdded(cache));
    var ctrl = new AbortController(), timer = setTimeout(function () { ctrl.abort(); }, CFG.FETCH_TIMEOUT_MS);
    var url = CFG.CARTA_CSV_URL + (CFG.CARTA_CSV_URL.indexOf('?') > -1 ? '&' : '?') + 't=' + Date.now();
    return fetch(url, { signal: ctrl.signal }).then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); return r.text(); })
      .then(function (t) {
        clearTimeout(timer);
        var items = parseMenu(t);
        if (!items || !items.length) throw new Error('Carta vacía');
        LS.set('cm_carta', items); setMenu(mergeAdded(items)); S.menuError = '';
      })
      .catch(function () { clearTimeout(timer); S.menuError = S.menu.length ? '' : 'No se pudo cargar la carta. Comprueba la conexión.'; })
      .then(function () { render(); });
  }
  var avail = function (it) { return S.synced ? !S.agotados.has(it.id) : it.csvAvail && !S.agotados.has(it.id); };

  /* ---------- opciones de producto (igual que la web de clientes) ---------- */
  var COFFEE_EXCL = ['cafe bombon', 'colacao', 'descafeinado de sobre'];
  // Una categoría que empieza por «_» es un extra (p. ej. «_Bubble» con los sabores): no sale en la carta ni en las
  // búsquedas, pero se puede marcar agotado desde la pestaña Agotados.
  var esOculta = function (cat) { return String(cat).charAt(0) === '_'; };
  var saboresBubble = function () { return S.menu.filter(function (p) { return norm(p.cat) === '_bubble'; }); };
  var CON_LECHE = ['colacao', 'descafeinado de sobre'];
  var TIPOS = ['Solo', 'Cortado', 'Mitad', 'Sombra', 'Nube', 'Manchado'];
  var LECHES_INFUSION = ['Agua', 'Leche', 'Leche sin lactosa', 'Leche vegetal'];
  var LECHES_CHAI = ['Leche', 'Leche sin lactosa', 'Leche vegetal'];
  // Refrescos de las copas: primero los más pedidos en este móvil, luego la lista inicial de config.js, luego el orden de la hoja.
  var mixUso = LS.get('cm_mixers', {});   // veces que se ha pedido cada refresco: llega del servidor (todos los móviles)
  function mixerPool(it) {
    var seed = (CFG.REFRESCOS_ORDEN || []).map(norm), orig = S.menu;
    var pos = function (p) { var i = seed.indexOf(norm(p.name)); return i === -1 ? 999 : i; };
    return S.menu.filter(function (p) { return p.cat === it.custom && avail(p); }).sort(function (a, b) {
      return ((mixUso[b.name] || 0) - (mixUso[a.name] || 0)) || (pos(a) - pos(b)) || (orig.indexOf(a) - orig.indexOf(b));
    });
  }
  var esCapuchino = function (it) { return /capuch/.test(norm(it.name)); }; // siempre es igual: no pide tipo de café
  var AZUCAR = ['Sin azúcar', 'Azúcar', 'Sacarina', 'Azúcar moreno'];
  function kindOf(it) {
    if (it.extra) return it.especificar ? 'especificar' : 'plain';
    var c = norm(it.custom);
    if (c === 'cafe' || c === 'cafes') return 'cafe';
    var cat = norm(it.cat);
    if ((cat === 'cafes' || cat === 'cafe') && COFFEE_EXCL.indexOf(norm(it.name)) === -1) return 'cafe';
    if (cat === 'dulces' && /^(crepe|gofre|tortita)s?\b/.test(norm(it.name))) return 'dulce';
    if (cat === 'infusiones') return 'infusion';
    // Tipo 'chai' = bebida con leche: chai, Colacao y descafeinado de sobre (leche + azúcar, sin tipo de café)
    if (cat === 'chai') return 'chai';
    if (cat === 'te frio') return 'tefrio';   // normal, con gas o bubble tea
    if ((cat === 'cafes' || cat === 'cafe') && CON_LECHE.indexOf(norm(it.name)) > -1) return 'chai';
    if ((cat === 'cafes' || cat === 'cafe') && norm(it.name) === 'cafe bombon') return 'azucar'; // el bombón solo lleva azúcar
    if (it.custom) {
      var pool = S.menu.filter(function (p) { return p.cat === it.custom && avail(p); });
      if (pool.length) return 'mix';
    }
    return 'plain';
  }

  /* ---------- mesas y comandas ---------- */
  var mesaName = function (m) { return m === 'Barra' ? 'Barra' : 'Mesa ' + m; };
  function queued() {
    return S.queue.map(function (q) { return { id: q.id, ts: q.ts, mesa: String(q.mesa), camarero: q.camarero, items: q.items, estado: q.error ? 'error' : 'sin', error: q.error }; });
  }
  function ordersOf(mesa) {
    var m = String(mesa);
    return S.comandas.filter(function (c) { return String(c.mesa) === m; }).concat(queued().filter(function (c) { return c.mesa === m; }))
      .sort(function (a, b) { return a.ts - b.ts; });
  }
  function statusOf(mesa) {
    var o = ordersOf(mesa);
    if (!o.length) return 'free';
    if (o.some(function (c) { return c.estado === 'sin' || c.estado === 'error'; })) return 'sin';
    if (o.some(function (c) { return c.estado === 'pendiente'; })) return 'pend';
    if (o.some(function (c) { return c.estado === 'lista'; })) return 'lista';
    return 'ok';
  }
  var STL = { free: 'Libre', sin: 'Sin enviar', pend: 'En barra', lista: 'Lista', ok: 'Servida' };
  var cart = function () { return S.carts[S.mesa] || (S.carts[S.mesa] = []); };
  var count = function (ls) { return ls.reduce(function (a, l) { return a + l.qty; }, 0); };
  var saveCarts = function () { LS.set('cm_carts', S.carts); };
  var saveQueue = function () { LS.set('cm_queue', S.queue); };

  /* ---------- vistas ---------- */
  function loginHtml() {
    var who = (S.session && S.session.who) || LS.get('cm_who', '') || '';
    return '<main class="login"><h1>Marchando</h1><p>Comandas de Atlantida Cafe. Solo para el equipo.</p>' +
      '<label for="pin">PIN del equipo</label><input id="pin" class="field" type="password" inputmode="numeric" autocomplete="off" maxlength="12" aria-describedby="lerr">' +
      '<label id="wl">¿Quién eres?</label><div class="names" role="group" aria-labelledby="wl">' +
      CFG.CAMAREROS.map(function (n) { return '<button data-act="who" data-v="' + esc(n) + '" aria-pressed="' + (n === who) + '">' + esc(n) + '</button>'; }).join('') + '</div>' +
      '<p class="err" id="lerr" role="alert">' + esc(S.loginError) + '</p>' +
      '<button class="btn" data-act="login"' + (S.busy.login ? ' disabled' : '') + '>' + (S.busy.login ? 'Entrando…' : 'Entrar') + '</button>' +
      '<p class="hint" style="margin-top:18px">En el iPhone: Compartir → «Añadir a pantalla de inicio» para instalarla.</p></main>';
  }
  function topHtml() {
    var q = S.queue.length;
    var st = q ? ['wait', q + (q === 1 ? ' sin enviar' : ' sin enviar')] : S.online ? ['', 'En línea'] : ['off', 'Sin conexión'];
    return '<div class="top"><div class="brand">Marchando</div><div class="who"><span class="sync ' + st[0] + '" title="Último dato: ' + (S.lastSync ? hm(S.lastSync) : '—') + '"><i></i>' + st[1] + '</span>' +
      '<button class="chip" data-act="account" aria-label="Cuenta">' + esc(S.session.who) + '</button></div></div>';
  }
  function bannerHtml() {
    var errs = S.queue.filter(function (q) { return q.error; });
    if (errs.length) return '<div class="banner err" role="alert">Una comanda fue rechazada: ' + esc(errs[0].error) + '<button data-act="discard" data-id="' + esc(errs[0].id) + '">Descartar</button></div>';
    if (S.queue.length && !S.online) return '<div class="banner">Sin conexión. Las comandas se enviarán solas al volver.</div>';
    if (!S.online) return '<div class="banner">Sin conexión: los datos pueden no estar al día.</div>';
    return '';
  }
  function mesasHtml() {
    var pend = 0;
    var tiles = CFG.MESAS.map(function (m) {
      var s = statusOf(m); if (s === 'pend' || s === 'sin') pend++;
      return '<button class="tile ' + s + '" data-act="mesa" data-m="' + esc(m) + '" aria-label="' + esc(mesaName(m)) + ', ' + STL[s].toLowerCase() + '"><span class="n' + (m === 'Barra' ? ' t' : '') + '">' + esc(m) + '</span><span class="s">' + STL[s] + '</span></button>';
    }).join('');
    var lista = CFG.MESAS.filter(function (m) { return statusOf(m) === 'lista'; }).length;
    var sub = (pend ? pend + (pend === 1 ? ' mesa esperando' : ' mesas esperando') : 'Nada pendiente') + (lista ? ' · ' + lista + ' lista' + (lista === 1 ? '' : 's') + ' para servir' : '');
    return '<h1 class="title">Mesas</h1><p class="sub">' + sub + '</p><div class="tiles">' + tiles + '</div>';
  }
  function orderHtml(c) {
    var lbl = { sin: 'Sin enviar', error: 'Rechazada', pendiente: 'En barra', lista: 'Lista', servida: 'Servida' }[c.estado] || c.estado;
    var acts = '';
    if (c.estado === 'pendiente' || c.estado === 'lista') acts = '<div class="acts"><button class="mini' + (c.estado === 'lista' ? ' main' : '') + '" data-act="serve" data-id="' + esc(c.id) + '">Marcar servida</button></div>';
    if (c.estado === 'sin') acts = '<div class="acts"><button class="mini" data-act="retry">Reintentar ahora</button></div>';
    if (c.estado === 'error') acts = '<div class="acts"><button class="mini" data-act="discard" data-id="' + esc(c.id) + '">Descartar</button></div>';
    return '<article class="ord ' + (c.estado === 'lista' ? 'lista' : c.estado === 'pendiente' || c.estado === 'sin' ? 'pend' : '') + '"><header><span>' + hm(c.ts) + ' · ' + esc(c.camarero) + '</span><span class="st">' + lbl + '</span></header><ul>' +
      c.items.map(function (l) { var ex = [l.opcion, l.nota].filter(Boolean).join(' · '); return '<li><b>' + l.cantidad + '×</b> ' + esc(l.producto) + (ex ? ' <i>(' + esc(ex) + ')</i>' : '') + '</li>'; }).join('') + '</ul>' + acts + '</article>';
  }
  function mesaHtml() {
    var st = statusOf(S.mesa), orders = ordersOf(S.mesa);
    var q = norm(S.q);
    var list = q ? S.menu.filter(function (p) { return !esOculta(p.cat) && norm(p.name).indexOf(q) > -1; }) : S.menu.filter(function (p) { return p.cat === S.cat; });
    var c = cart();
    var grid = list.map(function (it) {
      var n = c.filter(function (l) { return l.productoId === it.id; }).reduce(function (a, l) { return a + l.qty; }, 0);
      var ok = avail(it), k = kindOf(it);
      return '<button class="prod' + (ok ? '' : ' off') + '" data-act="item" data-id="' + esc(it.id) + '"><span class="pn">' + esc(it.name) + '</span>' +
        (ok ? (k !== 'plain' ? '<span class="ph">con opciones</span>' : '') : '<span class="ph">Agotado</span>') + (n ? '<span class="bdg">' + n + '</span>' : '') + '</button>';
    }).join('');
    return '<div class="mh"><button class="back" data-act="back">‹ Mesas</button><span class="chip-s ' + st + '">' + STL[st] + '</span></div>' +
      '<h1 class="title">' + esc(mesaName(S.mesa)) + '</h1>' +
      (orders.length ? '<h2 class="sec">En la mesa</h2>' + orders.map(orderHtml).join('') +
        '<button class="link" data-act="free">' + (S.freeArm ? 'Toca otra vez para confirmar: liberar mesa' : 'Liberar mesa (cerrar cuenta)') + '</button>' : '') +
      '<h2 class="sec">Añadir a la comanda</h2>' +
      '<input class="field search" id="search" type="search" placeholder="Buscar producto…" value="' + esc(S.q) + '" aria-label="Buscar producto" style="min-height:48px;font-size:17px">' +
      (q ? '' : '<div class="chips" role="group" aria-label="Categorías">' + S.cats.map(function (x) { return '<button class="chip" data-act="cat" data-v="' + esc(x) + '" aria-pressed="' + (x === S.cat) + '">' + esc(x) + '</button>'; }).join('') + '</div>') +
      (S.menuError ? '<p class="err">' + esc(S.menuError) + '</p>' : '') +
      '<div class="pgrid">' + grid + '</div>' + (!list.length ? '<p class="sub">Sin resultados.</p>' : list.some(function (p) { return !p.extra; }) ? '<p class="hint">Mantén pulsado un producto para marcarlo como agotado.</p>' : '');
  }
  function agotadosHtml() {
    var q = norm(S.aq), total = S.menu.filter(function (p) { return !avail(p); }).length;
    var rows = S.menu.filter(function (p) { return !p.extra && (!q || norm(p.name).indexOf(q) > -1) && (!S.aonly || !avail(p)); });
    var html = '', last = null;
    rows.forEach(function (p) {
      if (p.cat !== last) { html += '<h2 class="acat">' + esc(esOculta(p.cat) ? p.cat.slice(1) + ' (extra)' : p.cat) + '</h2>'; last = p.cat; }
      var ok = avail(p);
      html += '<div class="arow"><span class="an">' + esc(p.name) + '</span><button class="sw' + (ok ? '' : ' off') + '" data-act="avail" data-id="' + esc(p.id) + '"' + (S.busy['a' + p.id] ? ' disabled' : '') + ' aria-label="' + esc(p.name) + ': ' + (ok ? 'disponible, tocar para agotar' : 'agotado, tocar para reponer') + '">' + (ok ? 'Disponible' : 'Agotado') + '</button></div>';
    });
    return '<h1 class="title">Agotados</h1><p class="sub">' + (total ? total + (total === 1 ? ' producto agotado' : ' productos agotados') + ' · también se ve en la web' : 'Todo disponible') + '</p>' +
      '<input class="field search" id="asearch" type="search" placeholder="Buscar producto…" value="' + esc(S.aq) + '" aria-label="Buscar producto" style="min-height:48px;font-size:17px">' +
      '<label class="toggle-only"><input type="checkbox" id="aonly"' + (S.aonly ? ' checked' : '') + '> Solo agotados</label>' + (html || '<p class="sub">Sin resultados.</p>');
  }
  /* ---------- almacén ---------- */
  var findStock = function (id) { return S.stock.filter(function (p) { return p.id === id; })[0]; };
  function stockCats() {
    var vistas = {}, out = [];
    S.stock.forEach(function (p) { var k = norm(p.categoria); if (p.categoria && !vistas[k]) { vistas[k] = 1; out.push(p.categoria); } });
    return out.sort(function (a, b) { return a.localeCompare(b, 'es'); });
  }
  var SIN_CAT = '__sin';
  function almacenHtml() {
    var q = norm(S.sq), cats = stockCats(), haySin = S.stock.some(function (p) { return !p.categoria; });
    if (S.scat && S.scat !== SIN_CAT && !cats.some(function (c) { return c === S.scat; })) S.scat = '';
    if (S.scat === SIN_CAT && !haySin) S.scat = '';
    var ceros = S.stock.filter(function (p) { return p.cantidad === 0; }).length;
    if (S.szero && !ceros) S.szero = false;
    var rows = S.stock.filter(function (p) {
      if (S.szero && p.cantidad !== 0) return false;
      if (q) return norm(p.nombre).indexOf(q) > -1 || norm(p.categoria).indexOf(q) > -1;   // al buscar se mira en todas las categorías
      if (S.szero) return true;   // «Sin stock» enseña todas las categorías
      return !S.scat || (S.scat === SIN_CAT ? !p.categoria : p.categoria === S.scat);
    }).sort(function (a, b) { return (a.categoria || '~').localeCompare(b.categoria || '~', 'es') || a.nombre.localeCompare(b.nombre, 'es'); });
    var html = '', last = null, grouped = !S.scat || q || S.szero;
    rows.forEach(function (p) {
      if (grouped && cats.length && p.categoria !== last) { html += '<h2 class="acat">' + esc(p.categoria || 'Sin categoría') + '</h2>'; last = p.categoria; }
      html += '<div class="arow"><button class="an anb" data-act="stockedit" data-id="' + esc(p.id) + '" aria-label="Editar o borrar ' + esc(p.nombre) + '">' + esc(p.nombre) + '<span class="ac">' + esc(p.unidad) + (p.ideal != null ? ' · ideal ' + p.ideal : '') + ' · Editar ✎</span></button>' +
        '<div class="q"><button class="qb" data-act="stk" data-id="' + esc(p.id) + '" data-d="-1"' + (p.cantidad <= 0 ? ' disabled' : '') + ' aria-label="Restar uno a ' + esc(p.nombre) + '">−</button>' +
        '<button class="stn" data-act="stockedit" data-id="' + esc(p.id) + '" aria-label="' + esc(p.nombre) + ': ' + p.cantidad + ' ' + esc(p.unidad) + ', tocar para editar">' + p.cantidad + '</button>' +
        '<button class="qb" data-act="stk" data-id="' + esc(p.id) + '" data-d="1" aria-label="Sumar uno a ' + esc(p.nombre) + '">+</button></div></div>';
    });
    var chips = (cats.length && !q && !S.szero) ? '<div class="chips" role="group" aria-label="Categorías">' +
      [''].concat(cats).concat(haySin ? [SIN_CAT] : []).map(function (c) {
        return '<button class="chip" data-act="scat" data-v="' + esc(c) + '" aria-pressed="' + (c === S.scat) + '">' + esc(c === '' ? 'Todas' : c === SIN_CAT ? 'Sin categoría' : c) + '</button>';
      }).join('') + '</div>' : '';
    return '<h1 class="title">Almacén</h1><p class="sub">' + (S.stock.length ? S.stock.length + (S.stock.length === 1 ? ' producto' : ' productos') + ' · lo ven todos los móviles' : 'Aún no hay nada. Añade el primer producto.') + '</p>' +
      '<button class="btn" data-act="stockadd" style="margin-bottom:10px">＋ Añadir producto</button>' +
      (S.stock.length ? '<button class="btn ghost" data-act="shop" style="margin-bottom:10px">Lista de la compra' + (listaCompra().length ? ' (' + listaCompra().length + ')' : '') + '</button>' : '') +
      (S.stock.length ? '<input class="field search" id="ssearch" type="search" placeholder="Buscar producto…" value="' + esc(S.sq) + '" aria-label="Buscar en el almacén" style="min-height:48px;font-size:17px">' : '') +
      (ceros || S.szero ? '<label class="toggle-only"><input type="checkbox" id="szero"' + (S.szero ? ' checked' : '') + '> Solo sin stock (' + ceros + ')</label>' : '') +
      chips + (html || (S.stock.length ? '<p class="sub">Sin resultados.</p>' : '')) +
      (S.stock.length ? '<p class="hint">Toca el nombre o el número para corregir el producto, cambiar la categoría o borrarlo.</p>' : '');
  }
  function catSelect(id, val, nuevaVal, inputId) {
    return '<select id="' + id + '" class="selectf"><option value="">Sin categoría</option>' +
      stockCats().map(function (c) { return '<option value="' + esc(c) + '"' + (val === c ? ' selected' : '') + '>' + esc(c) + '</option>'; }).join('') +
      '<option value="__nueva"' + (val === '__nueva' ? ' selected' : '') + '>＋ Nueva categoría…</option></select>' +
      (val === '__nueva' ? '<input id="' + inputId + '" class="field" type="text" maxlength="30" autocomplete="off" placeholder="Nombre de la categoría" value="' + esc(nuevaVal) + '" style="margin-top:8px">' : '');
  }
  function listaCompra() {
    return S.stock.filter(function (p) { return p.ideal != null && p.cantidad < p.ideal; })
      .sort(function (a, b) { return (a.categoria || '~').localeCompare(b.categoria || '~', 'es') || a.nombre.localeCompare(b.nombre, 'es'); });
  }
  function listaCompraTexto() {
    var out = ['Lista de la compra'], last = null;
    listaCompra().forEach(function (p) {
      if (p.categoria !== last) { out.push('', (p.categoria || 'Sin categoría') + ':'); last = p.categoria; }
      out.push('- ' + (p.ideal - p.cantidad) + ' ' + p.unidad.toLowerCase() + ' de ' + p.nombre);
    });
    return out.join('\n');
  }
  function shopSheet() {
    var l = listaCompra(), sin = S.stock.filter(function (p) { return p.ideal == null; }).length, html = '', last = null;
    l.forEach(function (p) {
      if (p.categoria !== last) { html += '<h2 class="acat">' + esc(p.categoria || 'Sin categoría') + '</h2>'; last = p.categoria; }
      html += '<div class="arow"><span class="an">' + esc(p.nombre) + '<span class="ac">tienes ' + p.cantidad + ' · ideal ' + p.ideal + '</span></span><b class="buy">' + (p.ideal - p.cantidad) + ' ' + esc(p.unidad) + '</b></div>';
    });
    return '<div class="sh-h"><h2>Lista de la compra</h2><button class="ibtn" data-act="close" aria-label="Cerrar">×</button></div>' +
      (l.length ? html + '<button class="btn" data-act="shopcopy" style="margin-top:14px">Copiar lista</button>' : '<p class="sub">No hace falta comprar nada: todo está en su stock ideal o por encima.</p>') +
      (sin ? '<p class="hint">' + sin + (sin === 1 ? ' producto no tiene' : ' productos no tienen') + ' stock ideal y no salen aquí. Ponlo en Editar.</p>' : '');
  }
  var UNIDADES = ['Cajas', 'Unidades'];
  function stockAddSheet() {
    var f = S.sf;
    return '<div class="sh-h"><h2>Nuevo en el almacén</h2><button class="ibtn" data-act="close" aria-label="Cerrar">×</button></div><div class="aform">' +
      '<label for="s-name">Nombre</label><input id="s-name" class="field" type="text" maxlength="60" autocomplete="off" value="' + esc(f.name) + '">' +
      '<label for="s-qty">Cantidad inicial</label><input id="s-qty" class="field" type="text" inputmode="numeric" autocomplete="off" value="' + esc(f.qty) + '">' +
      '<label for="s-ideal">Stock ideal (opcional)</label><input id="s-ideal" class="field" type="text" inputmode="numeric" autocomplete="off" placeholder="cuánto quieres tener siempre" value="' + esc(f.ideal) + '">' +
      '<label for="s-cat">Categoría</label>' + catSelect('s-cat', f.cat, f.newCat, 's-newcat') +
      '<label for="s-unit">Unidad</label><div class="opts" style="margin-bottom:8px">' + UNIDADES.map(function (u) { return chipL('sunit', u, u, norm(f.unit) === norm(u)); }).join('') + '</div>' +
      '<input id="s-unit" class="field" type="text" maxlength="20" autocomplete="off" placeholder="o escribe otra (botellas, kg…)" value="' + esc(f.unit) + '">' +
      '<p class="err" role="alert">' + esc(f.err) + '</p><button class="btn" data-act="stockaddgo"' + (S.busy.stockadd ? ' disabled' : '') + '>' + (S.busy.stockadd ? 'Añadiendo…' : 'Añadir al almacén') + '</button></div>';
  }
  function stockEditSheet() {
    var e = S.sedit, p = findStock(e.id);
    if (!p) return '<div class="sh-h"><h2>Almacén</h2><button class="ibtn" data-act="close" aria-label="Cerrar">×</button></div><p class="sub">Este producto ya no existe.</p>';
    return '<div class="sh-h"><h2>Editar producto</h2><button class="ibtn" data-act="close" aria-label="Cerrar">×</button></div>' +
      '<div class="aform"><label for="e-name">Nombre</label><input id="e-name" class="field" type="text" maxlength="60" autocomplete="off" value="' + esc(e.name) + '">' +
      '<label for="s-val">Cantidad</label><input id="s-val" class="field" type="text" inputmode="numeric" autocomplete="off" value="' + esc(e.val) + '">' +
      '<label for="e-ideal">Stock ideal (vacío = sin stock ideal)</label><input id="e-ideal" class="field" type="text" inputmode="numeric" autocomplete="off" value="' + esc(e.ideal) + '">' +
      '<label for="e-unit">Unidad</label><input id="e-unit" class="field" type="text" maxlength="20" autocomplete="off" value="' + esc(e.unit) + '">' +
      '<label for="e-cat">Categoría</label>' + catSelect('e-cat', e.cat, e.newCat, 'e-newcat') +
      '<p class="err" role="alert">' + esc(e.err) + '</p><button class="btn" data-act="stockfix">Guardar</button>' +
      '<button class="btn ghost" data-act="stockdel" style="margin-top:8px">' + (e.arm ? 'Pulsa otra vez para quitarlo del almacén' : 'Quitar del almacén') + '</button></div>';
  }
  /* ---------- añadir producto ---------- */
  var CON_REFRESCO_POR_DEFECTO = ['ron', 'whisky', 'ginebra', 'vodka'];
  function categoriasDisponibles() {
    var vistas = {}, out = [];
    S.cats.concat(S.catsServer).forEach(function (c) { var k = norm(c); if (c && !esOculta(c) && !esCategoriaExtra(c) && !vistas[k]) { vistas[k] = 1; out.push(c); } });
    return out;
  }
  function categoriaElegida() { return S.add.cat === '__nueva' ? S.add.newCat.replace(/\s+/g, ' ').trim() : S.add.cat; }
  function anadirHtml() {
    var f = S.add;
    return '<h1 class="title">Añadir</h1><p class="sub">Producto nuevo para la carta. Se ve en la web en unos minutos.</p><div class="aform">' +
      '<label for="a-name">Nombre</label><input id="a-name" class="field" type="text" maxlength="60" autocomplete="off" value="' + esc(f.name) + '">' +
      '<label for="a-price">Precio (€)</label><input id="a-price" class="field" type="text" inputmode="decimal" placeholder="2,50" autocomplete="off" value="' + esc(f.price) + '">' +
      '<label for="a-cat">Categoría</label><select id="a-cat" class="selectf"><option value="">Elige una categoría…</option>' +
      categoriasDisponibles().map(function (c) { return '<option value="' + esc(c) + '"' + (f.cat === c ? ' selected' : '') + '>' + esc(c) + '</option>'; }).join('') +
      '<option value="__nueva"' + (f.cat === '__nueva' ? ' selected' : '') + '>＋ Nueva categoría…</option></select>' +
      (f.cat === '__nueva' ? '<label for="a-newcat">Nombre de la nueva categoría</label><input id="a-newcat" class="field" type="text" maxlength="30" autocomplete="off" value="' + esc(f.newCat) + '">' : '') +
      '<div class="tg" style="margin-top:16px"><button class="tog" data-act="aref" aria-pressed="' + f.ref + '">Se sirve con refresco</button></div>' +
      '<p class="hint" style="margin:0 0 6px">Actívalo en copas y combinados: al pedirlos preguntará con qué refresco.</p>' +
      '<p class="err" role="alert">' + esc(f.err) + '</p><button class="btn" data-act="arev">Revisar y añadir</button></div>';
  }
  function addConfirmSheet() {
    var f = S.add, cat = categoriaElegida(), precio = parseFloat(f.price.replace(',', '.'));
    var nueva = f.cat === '__nueva' && !categoriasDisponibles().some(function (c) { return norm(c) === norm(cat); });
    return '<div class="sh-h"><h2>Revisa</h2><button class="ibtn" data-act="close" aria-label="Cerrar">×</button></div>' +
      '<div class="ord"><ul><li><b>' + esc(f.name.trim()) + '</b></li><li>' + eur(precio) + '</li><li>Categoría: ' + esc(cat) + (nueva ? ' (nueva)' : '') + '</li><li>' + (f.ref ? 'Se sirve con refresco' : 'Sin refresco') + '</li></ul></div>' +
      '<p class="sub">Saldrá en la carta de la web en unos minutos. Para corregirlo después hay que editarlo en el Sheet.</p>' +
      '<button class="btn" data-act="addgo"' + (S.busy.add ? ' disabled' : '') + '>' + (S.busy.add ? 'Añadiendo…' : 'Añadir a la carta') + '</button>' +
      '<button class="btn ghost" data-act="close" style="margin-top:8px">Volver</button>';
  }
  function dockHtml() {
    var n = S.tab === 'mesas' && S.mesa != null ? count(cart()) : 0;
    var listas = CFG.MESAS.filter(function (m) { return statusOf(m) === 'lista'; }).length;
    return (n ? '<button class="cartbar" data-act="cart"><span>' + n + (n === 1 ? ' artículo' : ' artículos') + '</span><span>Revisar y enviar ›</span></button>' : '') +
      '<nav class="tabs" aria-label="Secciones"><button data-act="tab" data-v="mesas"' + (S.tab === 'mesas' ? ' aria-current="page"' : '') + '>Mesas' + (listas ? '<span class="n">' + listas + '</span>' : '') + '</button>' +
      '<button data-act="tab" data-v="agotados"' + (S.tab === 'agotados' ? ' aria-current="page"' : '') + '>Agotados</button>' +
      '<button data-act="tab" data-v="almacen"' + (S.tab === 'almacen' ? ' aria-current="page"' : '') + '>Almacén</button>' +
      '<button data-act="tab" data-v="anadir"' + (S.tab === 'anadir' ? ' aria-current="page"' : '') + '>Añadir</button></nav>';
  }
  function render() {
    var y = window.scrollY;
    var app = $('#app');
    if (!S.session) { app.innerHTML = loginHtml(); return; }
    var body = S.tab === 'agotados' ? agotadosHtml() : S.tab === 'almacen' ? almacenHtml() : S.tab === 'anadir' ? anadirHtml() : S.mesa == null ? mesasHtml() : mesaHtml();
    app.innerHTML = '<div class="shell">' + topHtml() + bannerHtml() + body + '</div><div class="dock"><div class="dock-in">' + dockHtml() + '</div></div>';
    window.scrollTo(0, y);
    lastSig = signature();
  }
  function signature() { return JSON.stringify([S.comandas, Array.from(S.agotados), S.online, S.queue.length, S.menu.length, S.stock]); }
  function renderSoft() {
    var a = document.activeElement;
    if (a && /INPUT|TEXTAREA|SELECT/.test(a.tagName)) return;
    if (S.sheet) { return; }
    if (signature() !== lastSig) render();
  }

  /* ---------- hojas ---------- */
  function chipB(g, v, on) { return '<button class="chip" data-act="pick" data-g="' + g + '" data-v="' + esc(v) + '" aria-pressed="' + on + '">' + esc(v) + '</button>'; }
  function chipL(g, v, label, on) { return '<button class="chip" data-act="pick" data-g="' + g + '" data-v="' + esc(v) + '" aria-pressed="' + on + '">' + esc(label) + '</button>'; }
  function togB(g, label, on) { return '<button class="tog" data-act="tog" data-g="' + g + '" aria-pressed="' + on + '">' + label + '</button>'; }
  function cartSheet() {
    var c = cart();
    return '<div class="sh-h"><h2>' + esc(mesaName(S.mesa)) + '</h2><button class="ibtn" data-act="close" aria-label="Cerrar">×</button></div>' +
      (c.length ? '<ul class="lines">' + c.map(function (l, i) {
        return '<li><div class="ln"><span class="lt">' + esc(l.name) + (l.opcion ? '<small>' + esc(l.opcion) + '</small>' : '') + '</span><div class="q"><button class="qb" data-act="dec" data-i="' + i + '" aria-label="Quitar uno">−</button><span class="qn">' + l.qty + '</span><button class="qb" data-act="inc" data-i="' + i + '" aria-label="Añadir uno">+</button></div></div>' +
          '<input class="note" data-note="' + i + '" value="' + esc(l.nota) + '" placeholder="Nota (sin hielo, con limón…)" maxlength="60" aria-label="Nota para ' + esc(l.name) + '"></li>';
      }).join('') + '</ul>' : '<p class="sub">La comanda está vacía.</p>') +
      '<button class="btn" data-act="send"' + (c.length ? '' : ' disabled') + '>Enviar a barra · ' + count(c) + '</button>';
  }
  function optSheet() {
    var o = S.opt, it = o.item, g = '';
    if (o.kind === 'cafe') {
      g += (o.noTipo ? '' : '<div class="grp"><h3 class="sec">Tipo</h3><div class="opts">' + TIPOS.map(function (t) { return chipB('tipo', t, o.tipo === t); }).join('') + '</div></div>') +
        '<div class="tg">' + togB('desc', 'Descafeinado', o.desc) + togB('lac', 'Sin lactosa', o.lac) + togB('veg', 'Leche vegetal', o.veg) + '</div>' +
        '<div class="grp"><h3 class="sec">Azúcar</h3><div class="opts">' + AZUCAR.map(function (t) { return chipB('azucar', t, o.azucar === t); }).join('') + '</div></div>';
    } else if (o.kind === 'infusion' || o.kind === 'chai') {
      g += '<div class="grp"><h3 class="sec">Con</h3><div class="opts">' + (o.kind === 'chai' ? LECHES_CHAI : LECHES_INFUSION).map(function (t) { return chipB('leche', t, o.leche === t); }).join('') + '</div></div>' +
        '<div class="grp"><h3 class="sec">Azúcar</h3><div class="opts">' + AZUCAR.map(function (t) { return chipB('azucar', t, o.azucar === t); }).join('') + '</div></div>';
    } else if (o.kind === 'dulce') {
      var grupo = function (titulo, g2, valores, sel) {
        return '<div class="grp"><h3 class="sec">' + titulo + '</h3><div class="opts">' + valores.map(function (v) { return chipL(g2, v[0], v[1], sel === v[0]); }).join('') + '</div></div>';
      };
      var par = function (n) { return [n, n]; };
      g += grupo('Salsa', 'salsa', [['', 'Sin salsa']].concat(CFG.SALSAS.map(par)), o.salsa) +
        grupo('Topping', 'topping', [['', 'Sin topping']].concat(CFG.TOPPINGS.map(par)), o.topping) +
        grupo('Nata', 'nata', ['Con nata', 'Sin nata'].map(par), o.nata);
    } else if (o.kind === 'especificar') {
      g += '<div class="grp"><h3 class="sec">¿Cuál?</h3><input id="o-texto" class="field" type="text" maxlength="60" autocomplete="off" placeholder="Ej: croissant, tarta de queso…" value="' + esc(o.texto) + '"></div>';
    } else if (o.kind === 'tefrio') {
      var sabores = saboresBubble().filter(avail);
      g += '<div class="grp"><h3 class="sec">Tipo</h3><div class="opts">' + chipL('tipoTe', '', 'Normal', o.tipoTe === '') + chipL('tipoTe', 'gas', 'Con gas', o.tipoTe === 'gas') +
        (sabores.length ? chipL('tipoTe', 'bubble', 'Bubble tea', o.tipoTe === 'bubble') : '<button class="chip" disabled aria-disabled="true">Bubble tea (agotado)</button>') + '</div></div>';
      if (o.tipoTe === 'bubble') g += '<div class="grp"><h3 class="sec">Sabor del bubble</h3><div class="opts">' + sabores.map(function (p) { return chipB('sabor', p.name, o.sabor === p.name); }).join('') + '</div></div>';
    } else if (o.kind === 'azucar') {
      g += '<div class="grp"><h3 class="sec">Azúcar</h3><div class="opts">' + AZUCAR.map(function (t) { return chipB('azucar', t, o.azucar === t); }).join('') + '</div></div>';
    } else if (o.kind === 'mix') {
      var pool = mixerPool(it);
      g += '<div class="grp"><h3 class="sec">Con</h3><div class="opts">' + chipB('mixer', 'Sin refresco', o.mixer === '') .replace('data-v="Sin refresco"', 'data-v=""') +
        pool.map(function (p) { return chipB('mixer', p.name, o.mixer === p.name); }).join('') + '</div></div>';
    }
    return '<div class="sh-h"><h2>' + esc(it.name) + '</h2><button class="ibtn" data-act="close" aria-label="Cerrar">×</button></div>' + g +
      '<p class="err" role="alert">' + esc(o.error || '') + '</p>' +
      '<div class="addrow"><div class="q"><button class="qb" data-act="oq" data-d="-1" aria-label="Quitar uno">−</button><span class="qn">' + o.qty + '</span><button class="qb" data-act="oq" data-d="1" aria-label="Añadir uno">+</button></div><button class="btn" data-act="oadd">Añadir</button></div>';
  }
  function availSheet() {
    var it = S.opt.item, ok = avail(it);
    return '<div class="sh-h"><h2>' + esc(it.name) + '</h2><button class="ibtn" data-act="close" aria-label="Cerrar">×</button></div>' +
      '<p class="sub">Ahora está <b>' + (ok ? 'disponible' : 'agotado') + '</b>. El cambio lo ven todos los móviles y la web de clientes.</p>' +
      '<button class="btn" data-act="availgo" data-id="' + esc(it.id) + '">' + (ok ? 'Marcar como agotado' : 'Volver a ponerlo disponible') + '</button>';
  }
  function accountSheet() {
    return '<div class="sh-h"><h2>Cuenta</h2><button class="ibtn" data-act="close" aria-label="Cerrar">×</button></div>' +
      '<div class="grp"><h3 class="sec">Camarero</h3><div class="names">' + CFG.CAMAREROS.map(function (n) { return '<button data-act="setwho" data-v="' + esc(n) + '" aria-pressed="' + (n === S.session.who) + '">' + esc(n) + '</button>'; }).join('') + '</div></div>' +
      '<button class="btn ghost" data-act="logout">Salir (borra el PIN de este móvil)</button>';
  }
  function renderSheet() {
    var s = $('#sheet');
    if (!S.sheet) { s.hidden = true; return; }
    $('#sheetbody').innerHTML = S.sheet === 'cart' ? cartSheet() : S.sheet === 'opt' ? optSheet() : S.sheet === 'avail' ? availSheet() : S.sheet === 'addconfirm' ? addConfirmSheet() : S.sheet === 'shop' ? shopSheet() : S.sheet === 'stockadd' ? stockAddSheet() : S.sheet === 'stockedit' ? stockEditSheet() : accountSheet();
    s.hidden = false;
  }
  function toast(msg) {
    var t = $('#toast'); t.textContent = msg; t.hidden = false;
    clearTimeout(toast.h); toast.h = setTimeout(function () { t.hidden = true; }, 2600);
  }
  function openSheet(name) { $('#toast').hidden = true; S.sheet = name; renderSheet(); }
  function closeSheet() { S.sheet = null; renderSheet(); render(); }

  /* ---------- sincronización ---------- */
  function logout(msg) {
    LS.del('cm_session'); S.session = null; S.synced = false; S.loginError = msg || ''; S.sheet = null; renderSheet(); render();
  }
  function sync() {
    if (!S.session) return Promise.resolve();
    return api('state').then(function (j) {
      S.comandas = j.comandas || []; S.catsServer = j.categorias || S.catsServer; S.agotados = new Set(j.agotados || []); S.synced = true; S.online = true; S.lastSync = Date.now();
      if (j.refrescos) { mixUso = j.refrescos; LS.set('cm_mixers', mixUso); }
      if (j.almacen && !S.stockPend) S.stock = j.almacen;   // si hay cambios en vuelo, el siguiente sync trae el estado final
      LS.set('cm_state', { comandas: S.comandas, agotados: j.agotados || [], almacen: S.stock });
    }).catch(function (e) {
      if (e.kind === 'auth') { logout(e.message); return; }
      S.online = false;
    }).then(function () { renderSoft(); if (!S.online) render(); });
  }
  var retryTimer = null;
  var flushing = false;
  function flushQueue() {
    if (flushing || !S.session) return Promise.resolve();
    flushing = true;
    var step = function () {
      var item = S.queue.filter(function (x) { return !x.error; })[0];
      if (!item) return Promise.resolve();
      return api('comanda', { id: item.id, mesa: item.mesa, camarero: item.camarero, items: item.items }).then(function () {
        S.queue = S.queue.filter(function (x) { return x !== item; }); saveQueue();
        S.comandas.push({ id: item.id, ts: item.ts, mesa: String(item.mesa), camarero: item.camarero, items: item.items, estado: 'pendiente' });
        S.online = true; render();
        return step();
      }, function (e) {
        if (e.kind === 'auth') { logout(e.message); return; }
        if (e.kind === 'server') { item.error = e.message; saveQueue(); render(); return step(); }
        S.online = false; clearTimeout(retryTimer); retryTimer = setTimeout(flushQueue, 5000); render();
      });
    };
    return step().then(function () { flushing = false; return sync(); }, function () { flushing = false; });
  }

  /* ---------- acciones ---------- */
  function addLine(it, opcion, qty, mixer) {
    var c = cart(), key = it.id + '|' + (opcion || '');
    var f = c.filter(function (l) { return l.key === key && !l.nota; })[0];
    if (f && mixer) f.mixer = mixer;
    if (f) f.qty = Math.min(CFG.MAX_CANTIDAD_LINEA, f.qty + qty);
    else c.push({ key: key, productoId: it.id, name: it.name, price: it.price, qty: Math.min(CFG.MAX_CANTIDAD_LINEA, qty), opcion: opcion || '', nota: '', mixer: mixer || '' });
    saveCarts();
  }
  function setAvail(it, disponible) {
    var prev = new Set(S.agotados), k = 'a' + it.id;
    if (S.busy[k]) return;
    S.busy[k] = true;
    if (disponible) S.agotados.delete(it.id); else S.agotados.add(it.id);
    render();
    api('disponibilidad', { productoId: it.id, disponible: disponible }).then(function (j) {
      S.agotados = new Set(j.agotados || Array.from(S.agotados)); S.synced = true;
      toast(it.name + (disponible ? ': disponible' : ': agotado'));
    }).catch(function (e) {
      S.agotados = prev;
      if (e.kind === 'auth') { logout(e.message); return; }
      toast(e.kind === 'net' ? 'Sin conexión: no se pudo cambiar' : 'No se pudo cambiar: ' + e.message);
    }).then(function () { delete S.busy[k]; render(); });
  }
  function stockErr(e, fallback) {
    if (e.kind === 'auth') { logout(e.message); return; }
    toast(e.kind === 'net' ? 'Sin conexión: no se pudo guardar' : (fallback || 'No se pudo guardar') + ': ' + e.message);
  }
  // Suma o resta con un delta: así dos móviles que tocan a la vez no se pisan.
  function stockDelta(p, d) {
    if (d < 0 && p.cantidad + d < 0) return;
    p.cantidad += d; S.stockPend++; render();
    api('stock_ajuste', { id: p.id, delta: d }).then(function (j) {
      S.stockPend--; if (!S.stockPend && j.almacen) S.stock = j.almacen;
    }).catch(function (e) {
      S.stockPend--; var q = findStock(p.id); if (q) q.cantidad = Math.max(0, q.cantidad - d);
      stockErr(e);
    }).then(function () { render(); });
  }
  var findItem = function (id) { return S.menu.filter(function (p) { return p.id === id; })[0]; };
  var pressTimer = null, longFired = false;

  var A = {
    who: function (d) { LS.set('cm_who', d.v); S.session = S.session || null; document.querySelectorAll('.names button').forEach(function (b) { b.setAttribute('aria-pressed', b.dataset.v === d.v); }); S._pickWho = d.v; },
    login: function () {
      var pin = ($('#pin').value || '').trim(), who = S._pickWho || LS.get('cm_who', '');
      if (!pin) { S.loginError = 'Escribe el PIN.'; render(); return; }
      if (!who) { S.loginError = 'Elige tu nombre.'; render(); return; }
      S.busy.login = true; S.loginError = ''; render();
      api('state', { pin: pin }).then(function (j) {
        S.session = { pin: pin, who: who }; LS.set('cm_session', S.session);
        S.comandas = j.comandas || []; S.catsServer = j.categorias || S.catsServer; S.agotados = new Set(j.agotados || []); S.synced = true; S.online = true; S.lastSync = Date.now();
        if (j.almacen) S.stock = j.almacen;
        if (j.refrescos) { mixUso = j.refrescos; LS.set('cm_mixers', mixUso); }
        delete S.busy.login; render(); flushQueue();
      }).catch(function (e) {
        delete S.busy.login;
        S.loginError = e.kind === 'net' ? 'No se pudo conectar (' + e.message + '). Inténtalo de nuevo.' : e.message;
        render();
      });
    },
    tab: function (d) { S.tab = d.v; if (d.v === 'mesas') S.mesa = null; S.freeArm = false; render(); window.scrollTo(0, 0); },
    mesa: function (d) { S.mesa = d.m; S.q = ''; S.freeArm = false; render(); window.scrollTo(0, 0); },
    back: function () { S.mesa = null; S.q = ''; render(); window.scrollTo(0, 0); },
    cat: function (d) { S.cat = d.v; render(); },
    item: function (d) {
      if (longFired) { longFired = false; return; }
      var it = findItem(d.id); if (!it) return;
      if (!avail(it)) { toast(it.name + ' está agotado'); return; }
      var k = kindOf(it);
      if (k === 'plain') { addLine(it, '', 1); render(); return; }
      S.opt = { item: it, kind: k, tipo: '', desc: false, lac: false, veg: false, azucar: 'Sin azúcar', mixer: '', leche: k === 'chai' ? 'Leche' : 'Agua', tipoTe: '', sabor: '', texto: '', salsa: '', topping: '', nata: '', noTipo: k === 'cafe' && esCapuchino(it), qty: 1, error: '' };
      openSheet('opt');
    },
    pick: function (d) { if (d.g === 'sunit') { S.sf.unit = d.v; S.sf.err = ''; renderSheet(); return; } S.opt[d.g] = d.v; S.opt.error = ''; if (d.g === 'tipoTe' && d.v !== 'bubble') S.opt.sabor = ''; renderSheet(); },
    tog: function (d) {
      S.opt[d.g] = !S.opt[d.g];
      if (S.opt[d.g] && d.g === 'lac') S.opt.veg = false;   // una sola leche alternativa
      if (S.opt[d.g] && d.g === 'veg') S.opt.lac = false;
      renderSheet();
    },
    oq: function (d) { S.opt.qty = Math.max(1, Math.min(CFG.MAX_CANTIDAD_LINEA, S.opt.qty + (+d.d))); renderSheet(); },
    oadd: function () {
      var o = S.opt, op = '';
      if (o.kind === 'cafe') {
        if (!o.noTipo && !o.tipo) { o.error = 'Elige qué tipo de café.'; renderSheet(); return; }
        op = [o.noTipo ? '' : o.tipo, o.desc ? 'Descafeinado' : '', o.lac ? 'Sin lactosa' : o.veg ? 'Leche vegetal' : '', o.azucar].filter(Boolean).join(', ');
      } else if (o.kind === 'infusion' || o.kind === 'chai') op = [o.leche, o.azucar].join(', ');
      else if (o.kind === 'azucar') op = o.azucar;
      else if (o.kind === 'dulce') {
        if (!o.nata) { o.error = 'Elige con o sin nata.'; renderSheet(); return; }
        op = [o.salsa ? 'Salsa ' + o.salsa : 'Sin salsa', o.topping ? 'topping ' + o.topping : 'sin topping', o.nata.toLowerCase()].join(', ');
      }
      else if (o.kind === 'especificar') op = (o.texto || '').replace(/\s+/g, ' ').trim();
      else if (o.kind === 'tefrio') {
        if (o.tipoTe === 'bubble') {
          if (!o.sabor) { o.error = 'Elige el sabor del bubble.'; renderSheet(); return; }
          if (!saboresBubble().some(function (p) { return p.name === o.sabor && avail(p); })) { o.error = 'Ese sabor se ha agotado. Elige otro.'; o.sabor = ''; renderSheet(); return; }
          op = 'Bubble ' + o.sabor;
        } else if (o.tipoTe === 'gas') op = 'Con gas';
      }
      else if (o.kind === 'mix') { op = o.mixer; if (op) { mixUso[op] = (mixUso[op] || 0) + o.qty; LS.set('cm_mixers', mixUso); } }
      addLine(o.item, op, o.qty, o.kind === 'mix' ? o.mixer : ''); S.sheet = null; renderSheet(); render(); toast('Añadido: ' + o.item.name);
    },
    cart: function () { openSheet('cart'); },
    close: closeSheet,
    inc: function (d) { var l = cart()[+d.i]; l.qty = Math.min(CFG.MAX_CANTIDAD_LINEA, l.qty + 1); saveCarts(); renderSheet(); },
    dec: function (d) { var c = cart(), l = c[+d.i]; l.qty--; if (l.qty <= 0) c.splice(+d.i, 1); saveCarts(); if (!c.length) { closeSheet(); return; } renderSheet(); },
    send: function () {
      var c = cart(); if (!c.length) return;
      var id = uid(), mesa = String(S.mesa);
      S.queue.push({ id: id, mesa: mesa, camarero: S.session.who, ts: Date.now(), error: null,
        items: c.map(function (l) { return { producto: l.name, cantidad: l.qty, opcion: l.opcion, nota: (l.nota || '').trim(), mixer: l.mixer || '' }; }) });
      saveQueue(); S.carts[S.mesa] = []; saveCarts(); S.sheet = null; renderSheet(); render();
      toast('¡Marchando! ' + mesaName(mesa) + ' enviada');
      flushQueue();
    },
    retry: function () { S.queue.forEach(function (q) { q.error = null; }); saveQueue(); flushQueue(); },
    discard: function (d) { S.queue = S.queue.filter(function (q) { return q.id !== d.id; }); saveQueue(); render(); },
    serve: function (d) {
      var c = S.comandas.filter(function (x) { return x.id === d.id; })[0]; if (!c) return;
      var prev = c.estado; c.estado = 'servida'; render();
      api('servir', { id: d.id, camarero: S.session.who }).then(sync).catch(function (e) {
        c.estado = prev; if (e.kind === 'auth') { logout(e.message); return; }
        toast('No se pudo marcar: ' + (e.kind === 'net' ? 'sin conexión' : e.message)); render();
      });
    },
    free: function () {
      if (!S.freeArm) { S.freeArm = true; render(); clearTimeout(A._fa); A._fa = setTimeout(function () { S.freeArm = false; render(); }, 4000); return; }
      var m = String(S.mesa), prev = S.comandas.slice();
      S.freeArm = false; S.comandas = S.comandas.filter(function (c) { return String(c.mesa) !== m; });
      S.queue = S.queue.filter(function (q) { return String(q.mesa) !== m || !q.error; }); saveQueue();
      render();
      api('liberar', { mesa: m }).then(function () { toast(mesaName(m) + ' libre'); sync(); }).catch(function (e) {
        S.comandas = prev; if (e.kind === 'auth') { logout(e.message); return; }
        toast('No se pudo liberar: ' + (e.kind === 'net' ? 'sin conexión' : e.message)); render();
      });
    },
    avail: function (d) { var it = findItem(d.id); if (it) setAvail(it, !avail(it)); },
    availgo: function (d) { var it = findItem(d.id); S.sheet = null; renderSheet(); if (it) setAvail(it, !avail(it)); },
    account: function () { openSheet('account'); },
    setwho: function (d) { S.session.who = d.v; LS.set('cm_session', S.session); LS.set('cm_who', d.v); renderSheet(); render(); },
    logout: function () { logout(''); },
    stk: function (d) { var p = findStock(d.id); if (p) stockDelta(p, +d.d); },
    shop: function () { openSheet('shop'); },
    shopcopy: function () {
      var t = listaCompraTexto();
      var ok = function () { toast('Lista copiada'); };
      var fallback = function () {
        var a = document.createElement('textarea'); a.value = t; a.style.cssText = 'position:fixed;opacity:0'; document.body.appendChild(a); a.select();
        try { document.execCommand('copy'); ok(); } catch (x) { toast('No se pudo copiar'); }
        document.body.removeChild(a);
      };
      if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(t).then(ok, fallback); else fallback();
    },
    scat: function (d) { S.scat = d.v; render(); },
    stockadd: function () { S.sf = { name: '', qty: '0', ideal: '', unit: '', cat: S.scat && S.scat !== SIN_CAT ? S.scat : '', newCat: '', err: '' }; openSheet('stockadd'); },
    stockaddgo: function () {
      var f = S.sf, cat = (f.cat === '__nueva' ? f.newCat : f.cat).replace(/\s+/g, ' ').trim(), name = f.name.replace(/\s+/g, ' ').trim(), unit = f.unit.replace(/\s+/g, ' ').trim(), qty = f.qty.trim() === '' ? '0' : f.qty.trim();
      f.err = '';
      if (S.busy.stockadd) return;
      if (!name) f.err = 'Escribe el nombre.';
      else if (!unit) f.err = 'Elige o escribe la unidad.';
      else if (!/^\d{1,5}$/.test(qty)) f.err = 'La cantidad ha de ser un número entero.';
      else if (f.ideal.trim() !== '' && !/^\d{1,5}$/.test(f.ideal.trim())) f.err = 'El stock ideal ha de ser un número entero.';
      else if (f.cat === '__nueva' && !cat) f.err = 'Escribe el nombre de la categoría.';
      else if (/^[=+\-@]/.test(name) || /^[=+\-@]/.test(unit) || /^[=+\-@]/.test(cat)) f.err = 'No puede empezar por = + - @.';
      else if (S.stock.some(function (p) { return norm(p.nombre) === norm(name); })) f.err = 'Ya existe «' + name + '» en el almacén.';
      if (f.err) { renderSheet(); return; }
      S.busy.stockadd = true; renderSheet();
      api('stock_alta', { nombre: name, cantidad: +qty, unidad: unit, categoria: cat, ideal: f.ideal.trim() === '' ? '' : +f.ideal.trim() }).then(function (j) {
        S.stock = j.almacen || S.stock; S.sheet = null; renderSheet(); render(); toast('Añadido: ' + name);
      }).catch(function (e) {
        if (e.kind === 'auth') { logout(e.message); return; }
        f.err = e.kind === 'net' ? 'Sin conexión: no se pudo añadir. Mira la lista antes de repetirlo.' : e.message;
        renderSheet();
      }).then(function () { delete S.busy.stockadd; if (S.sheet === 'stockadd') renderSheet(); });
    },
    stockedit: function (d) { var p = findStock(d.id); if (!p) return; S.sedit = { id: p.id, name: p.nombre, unit: p.unidad, ideal: p.ideal == null ? '' : String(p.ideal), val: String(p.cantidad), cat: p.categoria || '', newCat: '', arm: false, err: '' }; openSheet('stockedit'); },
    stockfix: function () {
      var e = S.sedit, p = findStock(e.id), v = e.val.trim();
      if (!p) { closeSheet(); return; }
      var cat = (e.cat === '__nueva' ? e.newCat : e.cat).replace(/\s+/g, ' ').trim();
      var name = e.name.replace(/\s+/g, ' ').trim(), unit = e.unit.replace(/\s+/g, ' ').trim();
      e.arm = false;
      if (!name) e.err = 'Escribe el nombre.';
      else if (!unit) e.err = 'Escribe la unidad.';
      else if (!/^\d{1,5}$/.test(v)) e.err = 'Escribe un número entero (0 o más).';
      else if (e.ideal.trim() !== '' && !/^\d{1,5}$/.test(e.ideal.trim())) e.err = 'El stock ideal ha de ser un número entero (o vacío).';
      else if (e.cat === '__nueva' && !cat) e.err = 'Escribe el nombre de la categoría.';
      else if (/^[=+\-@]/.test(name) || /^[=+\-@]/.test(unit) || /^[=+\-@]/.test(cat)) e.err = 'No puede empezar por = + - @.';
      else if (S.stock.some(function (x) { return x.id !== p.id && norm(x.nombre) === norm(name); })) e.err = 'Ya existe «' + name + '» en el almacén.';
      else e.err = '';
      if (e.err) { renderSheet(); return; }
      var canon = S.stock.filter(function (x) { return cat && norm(x.categoria) === norm(cat); })[0];
      if (canon) cat = canon.categoria;
      var qtyChanged = +v !== p.cantidad, catChanged = cat !== (p.categoria || ''), txtChanged = name !== p.nombre || unit !== p.unidad;
      var ideal = e.ideal.trim() === '' ? null : +e.ideal.trim(), idealChanged = ideal !== (p.ideal == null ? null : p.ideal);
      if (!qtyChanged && !catChanged && !txtChanged && !idealChanged) { closeSheet(); return; }
      var prev = { c: p.cantidad, k: p.categoria || '', n: p.nombre, u: p.unidad, i: p.ideal == null ? null : p.ideal };
      p.ideal = ideal; p.cantidad = +v; p.categoria = cat; p.nombre = name; p.unidad = unit; S.stockPend++; S.sheet = null; renderSheet(); render();
      var ps = Promise.resolve(), last;
      var step = function (a, d) { ps = ps.then(function () { return api(a, d); }).then(function (j) { last = j; }); };
      if (qtyChanged) step('stock_fijar', { id: p.id, cantidad: +v });
      if (catChanged) step('stock_categoria', { id: p.id, categoria: cat });
      if (idealChanged) step('stock_ideal', { id: p.id, ideal: ideal === null ? '' : ideal });
      if (txtChanged) step('stock_editar', { id: p.id, nombre: name, unidad: unit });
      ps.then(function () {
        S.stockPend--; if (!S.stockPend && last && last.almacen) S.stock = last.almacen; toast('Guardado: ' + name);
      }).catch(function (er) { S.stockPend--; p.cantidad = prev.c; p.categoria = prev.k; p.nombre = prev.n; p.unidad = prev.u; p.ideal = prev.i; stockErr(er); }).then(function () { render(); });
    },
    stockdel: function () {
      var e = S.sedit, p = findStock(e.id);
      if (!p) { closeSheet(); return; }
      if (!e.arm) { e.arm = true; renderSheet(); return; }
      var prev = S.stock.slice(); S.stock = S.stock.filter(function (x) { return x.id !== p.id; }); S.stockPend++; S.sheet = null; renderSheet(); render();
      api('stock_borrar', { id: p.id }).then(function (j) {
        S.stockPend--; if (!S.stockPend && j.almacen) S.stock = j.almacen; toast('Borrado: ' + p.nombre);
      }).catch(function (er) { S.stockPend--; S.stock = prev; stockErr(er); }).then(function () { render(); });
    },
    aref: function () { S.add.ref = !S.add.ref; render(); },
    arev: function () {
      var f = S.add, cat = categoriaElegida(), precio = f.price.replace(',', '.').trim();
      f.err = '';
      if (!f.name.trim()) f.err = 'Escribe el nombre.';
      else if (!/^\d{1,2}(\.\d{1,2})?$/.test(precio) || parseFloat(precio) <= 0) f.err = 'Precio no válido (ejemplo: 2,50).';
      else if (!f.cat) f.err = 'Elige una categoría.';
      else if (!cat) f.err = 'Escribe el nombre de la nueva categoría.';
      else if (/^[=+\-@]/.test(f.name.trim()) || /^[=+\-@]/.test(cat)) f.err = 'No puede empezar por = + - @.';
      else if (esCategoriaExtra(cat)) f.err = '«' + cat + '» es una categoría solo del comandero. Elige otra.';
      else if (S.menu.some(function (m) { return norm(m.name) === norm(f.name) && norm(m.cat) === norm(cat); })) f.err = 'Ya existe «' + f.name.trim() + '» en ' + cat + '.';
      if (f.err) { render(); return; }
      openSheet('addconfirm');
    },
    addgo: function () {
      var f = S.add;
      if (S.busy.add) return;
      S.busy.add = true; renderSheet();
      api('producto', { nombre: f.name.trim(), precio: f.price.trim(), categoria: categoriaElegida(), conRefresco: f.ref }).then(function (j) {
        var p = j.producto;
        var item = { id: p.id, name: p.nombre, price: p.precio, cat: p.categoria, custom: p.custom || '', csvAvail: true };
        S.added.push({ id: p.id, ts: Date.now(), item: item }); LS.set('cm_added', S.added);
        S.menu.push(item); setMenu(S.menu);
        if (S.catsServer.indexOf(p.categoria) === -1) S.catsServer.push(p.categoria);
        S.add = { name: '', price: '', cat: p.categoria, newCat: '', ref: f.ref, err: '' };
        S.sheet = null; renderSheet(); render();
        toast('Añadido: ' + p.nombre);
      }).catch(function (e) {
        if (e.kind === 'auth') { logout(e.message); return; }
        S.add.err = e.kind === 'net' ? 'Sin conexión: no se pudo añadir. Mira en Mesas si llegó antes de repetirlo.' : e.message;
        S.sheet = null; renderSheet(); render();
      }).then(function () { delete S.busy.add; });
    }
  };

  document.addEventListener('click', function (e) {
    var el = e.target.closest('[data-act]'); if (!el) return;
    var f = A[el.dataset.act]; if (f) f(el.dataset);
  });
  document.addEventListener('input', function (e) {
    var t = e.target;
    if (t.id === 'search') { S.q = t.value; var pos = t.selectionStart; render(); var n = $('#search'); if (n) { n.focus(); try { n.setSelectionRange(pos, pos); } catch (x) { /* nada */ } } }
    else if (t.id === 'asearch') { S.aq = t.value; var p2 = t.selectionStart; render(); var m = $('#asearch'); if (m) { m.focus(); try { m.setSelectionRange(p2, p2); } catch (x) { /* nada */ } } }
    else if (t.id === 'ssearch') { S.sq = t.value; var p3 = t.selectionStart; render(); var m3 = $('#ssearch'); if (m3) { m3.focus(); try { m3.setSelectionRange(p3, p3); } catch (x) { /* nada */ } } }
    else if (t.dataset && t.dataset.note !== undefined) { var l = cart()[+t.dataset.note]; if (l) { l.nota = t.value; saveCarts(); } }
  });
  document.addEventListener('change', function (e) { if (e.target.id === 'aonly') { S.aonly = e.target.checked; render(); } });
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && S.sheet) closeSheet();
    if (e.key === 'Enter' && e.target.id === 'pin') A.login();
  });
  /* pulsación larga en un producto: abrir hoja de agotado */
  document.addEventListener('pointerdown', function (e) {
    var el = e.target.closest('.prod'); if (!el) return;
    longFired = false; clearTimeout(pressTimer);
    pressTimer = setTimeout(function () {
      var it = findItem(el.dataset.id); if (!it || it.extra) return;   // los extras del comandero no se agotan desde la hoja
      longFired = true; S.opt = { item: it }; openSheet('avail');
    }, 600);
  });
  ['pointerup', 'pointercancel', 'pointermove', 'scroll'].forEach(function (ev) { document.addEventListener(ev, function () { clearTimeout(pressTimer); }, true); });
  document.addEventListener('contextmenu', function (e) { if (e.target.closest('.prod')) e.preventDefault(); });

  document.addEventListener('input', function (e) {
    var t = e.target;
    if (t.id === 'a-name') S.add.name = t.value;
    else if (t.id === 'a-price') S.add.price = t.value;
    else if (t.id === 'a-newcat') S.add.newCat = t.value;
    else if (t.id === 'o-texto' && S.opt) S.opt.texto = t.value;
    else if (t.id === 's-name') S.sf.name = t.value;
    else if (t.id === 's-qty') S.sf.qty = t.value;
    else if (t.id === 's-unit') { S.sf.unit = t.value; document.querySelectorAll('[data-g="sunit"]').forEach(function (b) { b.setAttribute('aria-pressed', norm(b.dataset.v) === norm(t.value)); }); }
    else if (t.id === 's-val') S.sedit.val = t.value;
    else if (t.id === 's-newcat') S.sf.newCat = t.value;
    else if (t.id === 's-ideal') S.sf.ideal = t.value;
    else if (t.id === 'e-ideal') S.sedit.ideal = t.value;
    else if (t.id === 'e-newcat') S.sedit.newCat = t.value;
    else if (t.id === 'e-name') S.sedit.name = t.value;
    else if (t.id === 'e-unit') S.sedit.unit = t.value;
  });
  document.addEventListener('change', function (e) {
    if (e.target.id === 'szero') { S.szero = e.target.checked; render(); return; }
    if (e.target.id === 's-cat') { S.sf.cat = e.target.value; renderSheet(); return; }
    if (e.target.id === 'e-cat') { S.sedit.cat = e.target.value; renderSheet(); return; }
    if (e.target.id !== 'a-cat') return;
    S.add.cat = e.target.value; S.add.err = '';
    S.add.ref = CON_REFRESCO_POR_DEFECTO.indexOf(norm(S.add.cat)) > -1;   // copas: con refresco por defecto
    render();
  });

  /* ---------- arranque ---------- */
  function poll() { if (document.visibilityState === 'visible' && S.session) { sync(); if (Date.now() - lastMenuLoad > 300000) loadMenu(); if (S.queue.some(function (q) { return !q.error; })) flushQueue(); } }
  setInterval(poll, CFG.POLL_MS);
  document.addEventListener('visibilitychange', poll);
  window.addEventListener('online', poll);
  window.addEventListener('offline', function () { S.online = false; render(); });
  if ('serviceWorker' in navigator && location.protocol !== 'file:') navigator.serviceWorker.register('sw.js').catch(function () { /* sin SW sigue funcionando */ });

  render();
  loadMenu().then(function () { if (S.session) { sync().then(flushQueue); } });
})();
