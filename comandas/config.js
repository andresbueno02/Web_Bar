/* Configuración de la app de comandas (Marchando). Nada secreto aquí: el PIN vive solo en Apps Script. */
window.COMANDAS_CONFIG = (function () {
  var cfg = {
    // Mismo Web App de Apps Script que usa la web de clientes (Code.gs amplía sus acciones).
    ENDPOINT: 'https://script.google.com/macros/s/AKfycbxKaLgBCakT02IikBb-sh6ZDzjiiVyijI3JOQ0kPOwZ1sEADUYvrDySGpns16PTK0ZL/exec',
    // Carta publicada (solo lectura). El estado "agotado" en vivo llega del backend, no de aquí.
    CARTA_CSV_URL: 'https://docs.google.com/spreadsheets/d/e/2PACX-1vQPBbB2NcLAQVaa1IN6uEpJtZgAhQ9a6vFoTV-x5mt4C-9ZXBhUAt-_N9YPjT9AbIrLP-atxAIAxcvG/pub?output=csv&gid=1419609544',
    // Nombres que aparecen al entrar. Cámbialos por los reales.
    CAMAREROS: ['Mamá', 'Carlos', 'Andrés', 'Virgi'],
    // Mesas 0-21 (las de los QR) más la barra.
    MESAS: (function () { var m = []; for (var i = 0; i <= 21; i++) m.push(String(i)); m.push('Barra'); return m; })(),
    // Crepes, gofres y tortitas (mismas listas que en app.js)
    SALSAS: ['Nutella', 'Nocilla', 'Nocilla blanca', 'Chocolate blanco', 'Chocolate crunch', 'Kinder', 'Kit Kat', 'Lotus', 'Turrón', 'Dulce de leche', 'Toffee'],
    TOPPINGS: ['Lacasitos', 'Conguitos', 'Oreo', 'Turrón', 'Galletas Lotus', 'Virutas de chocolate', 'Fideos de chocolate', 'Fideos de colores'],
    // Productos que solo existen en el comandero (no están en la hoja ni salen en la web). Sin precio.
    // «especificar» abre un campo de texto «¿Cuál?» al pedirlos (por ejemplo, qué dulce).
    EXTRAS_COMANDERO: {
      categoria: 'Picoteo',
      productos: [{ nombre: 'Frutos secos' }, { nombre: 'Patatas' }, { nombre: 'Aceitunas' }, { nombre: 'Dulces', especificar: true }]
    },
    // Orden de las categorías en la barra de chips (las que no estén aquí van al final, en el orden de la hoja).
    CAT_ORDER: ['Cafés', 'Dulces', 'Chai', 'Infusiones', 'Cerveza', 'Refrescos', 'Batidos y Zumos', 'Té Frío', 'Picoteo', 'Ron', 'Whisky', 'Ginebra', 'Vodka', 'Licores', 'Cocteles', 'Coctel del Dia', 'Vinos'],
    // Refrescos de las copas: los de esta lista salen primero, en este orden, hasta que la app aprenda cuáles se piden más
    // (el servidor cuenta lo que se pide en todos los móviles y pone arriba los más pedidos). Los nombres, tal cual están en la carta.
    REFRESCOS_ORDEN: ['Coca Cola', 'Coca Cola zero', 'Tónica', 'Camaleón', 'Fanta Naranja', 'Fanta Limón', 'Seven Up', 'Tónica zero', 'Agua', 'Agua con Gas', 'Casera Blanca', 'Limonada'],
    POLL_MS: 8000,
    FETCH_TIMEOUT_MS: 25000,
    MAX_CANTIDAD_LINEA: 20
  };
  // Solo en local (pruebas): ?api=http://localhost:8765/api&csv=/carta.csv
  var h = location.hostname;
  if (h === 'localhost' || h === '127.0.0.1') {
    var q = new URLSearchParams(location.search);
    if (q.get('api')) cfg.ENDPOINT = q.get('api');
    if (q.get('csv')) cfg.CARTA_CSV_URL = q.get('csv');
  }
  return cfg;
})();
