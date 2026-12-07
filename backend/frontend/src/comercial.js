
// ===== Datos originales del prototipo V1.2 (sin cambios) =====
// Número oficial, con código de país, sin + ni espacios. No inventar.
const CONFIG = Object.freeze({ whatsapp: '' });

// ---------- Datos del expediente (PRD-01 + INV-01) ----------
const PRODUCTS = [
  {sku:'FR-101', name:'Pastillas de freno delanteras', cat:'Frenos', price:128000, brand:'Frenotec', spec:'Juego x4 · semimetálico · con sensor acústico', warranty:6, stock:12, min:15, repo:3,
   fits:[['Mazda','2',2015,2020],['Mazda','3',2014,2019],['Mazda','CX-30',2020,2022]], compat:'Mazda 3 (2014–2019); Mazda 2 (2015–2020); CX-30 (2020–2022)'},
  {sku:'FR-102', name:'Disco de freno ventilado', cat:'Frenos', price:198000, brand:'Frenotec', spec:'Unidad · 259 mm · ventilado', warranty:6, stock:9, min:6, repo:5,
   fits:[['Renault','Logan',2013,2020],['Renault','Sandero',2013,2020],['Renault','Duster',2012,2019]], compat:'Renault Logan y Sandero (2013–2020); Duster 4x2 (2012–2019)'},
  {sku:'MO-201', name:'Filtro de aceite', cat:'Filtros', price:42000, brand:'Filtrex', spec:'Rosca 3/4-16 · válvula antidrenaje', warranty:3, stock:18, min:20, repo:7,
   fits:[['Chevrolet','Spark',2008,2021],['Chevrolet','Sail',2011,2019],['Chevrolet','Aveo',2008,2017],['Renault','Logan',2010,2022],['Renault','Sandero',2010,2022],['Renault','Duster',2012,2022]], compat:'Chevrolet Spark, Sail y Aveo; Renault 1.4/1.6 (rosca 3/4-16 UNF)'},
  {sku:'MO-202', name:'Kit de distribución', cat:'Motor', price:420000, brand:'Motrix', spec:'Correa + tensor + polea guía', warranty:12, stock:8, min:4, repo:7,
   fits:[['Chevrolet','Sail',2011,2019],['Chevrolet','Aveo',2008,2017]], compat:'Chevrolet Sail 1.4 (2011–2019); Aveo 1.4/1.6 (2008–2017)'},
  {sku:'SU-301', name:'Amortiguador delantero', cat:'Suspensión', price:286000, brand:'Suspentec', spec:'Delantero · aplica ambos lados', warranty:6, stock:11, min:8, repo:5,
   fits:[['Renault','Sandero',2012,2019],['Renault','Logan',2012,2019]], compat:'Renault Sandero y Logan (2012–2019)'},
  {sku:'SU-302', name:'Rótula de dirección', cat:'Suspensión', price:98000, brand:'Suspentec', spec:'Unidad', warranty:6, stock:10, min:8, repo:5,
   fits:[['Chevrolet','Spark GT',2011,2021],['Chevrolet','Beat',2011,2021]], compat:'Chevrolet Spark GT y Beat (2011–2021)'},
  {sku:'EL-401', name:'Batería 12V 60Ah', cat:'Eléctrico', price:385000, brand:'Voltra', spec:'Polaridad y borne según vehículo', warranty:12, stock:7, min:8, repo:3,
   fits:'confirmar', compat:'Varios modelos · polaridad y borne según vehículo: confirmar con asesor'},
  {sku:'EL-402', name:'Alternador', cat:'Eléctrico', price:690000, brand:'Voltra', spec:'Conector de 3 pines', warranty:6, stock:5, min:2, repo:10,
   fits:[['Chevrolet','Sail',2013,2019]], compat:'Chevrolet Sail 1.4 (2013–2019) · conector de 3 pines'},
  {sku:'RE-501', name:'Radiador', cat:'Refrigeración', price:475000, brand:'Termik', spec:'Transmisión mecánica', warranty:6, stock:6, min:4, repo:7,
   fits:[['Chevrolet','Spark GT',2011,2020],['Chevrolet','Beat',2011,2020]], compat:'Chevrolet Spark GT y Beat (2011–2020) · transmisión mecánica'},
  {sku:'RE-502', name:'Termostato', cat:'Refrigeración', price:76000, brand:'Termik', spec:'Motor K4M 1.6 16V', warranty:6, stock:12, min:10, repo:7,
   fits:[['Renault','Logan',2010,2022],['Renault','Sandero',2010,2022],['Renault','Duster',2012,2022]], compat:'Renault motor K4M 1.6 16V'},
  {sku:'FI-601', name:'Filtro de aire', cat:'Filtros', price:59000, brand:'Filtrex', spec:'Panel plisado', warranty:3, stock:15, min:15, repo:7,
   fits:[['Renault','Logan',2010,2022],['Renault','Sandero',2010,2022],['Renault','Duster',2012,2022]], compat:'Renault Logan, Sandero y Duster 1.6'},
  {sku:'FI-602', name:'Filtro de combustible', cat:'Filtros', price:67000, brand:'Filtrex', spec:'Filtro en línea', warranty:3, stock:14, min:10, repo:7,
   fits:[['Chevrolet','Sail',2011,2019],['Chevrolet','Aveo',2008,2017]], compat:'Chevrolet Sail y Aveo · filtro en línea'},
];
const VEHICLES = {Chevrolet:['Aveo','Beat','Sail','Spark','Spark GT'], Kia:['Picanto'], Mazda:['2','3','CX-30'], Nissan:['March'], Renault:['Duster','Logan','Sandero'], Toyota:['Hilux']};
const CLIENTS = {
  C001:{name:'Taller Demo A', seg:'Taller', city:'Medellín · Belén', veh:'Mecánica general · Mazda, Chevrolet, Renault', pay:'Crédito 30 días', auth:true},
  C002:{name:'Taller Demo B', seg:'Taller', city:'Bello · Niquía', veh:'Frenos y suspensión', pay:'Contado', auth:false},
  C004:{name:'Taller Demo C', seg:'Taller', city:'Itagüí · Santa María', veh:'Mecánica general y sincronización', pay:'Crédito 15 días', auth:true},
  C005:{name:'Taller Demo D', seg:'Taller', city:'Envigado · Centro', veh:'Diagnóstico electrónico y motor', pay:'Crédito 30 días', auth:true},
  C006:{name:'Cliente Demo A', seg:'Particular', city:'Medellín · Laureles', veh:'Renault Sandero 2016', pay:'Contado', auth:false},
  C009:{name:'Cliente Demo B', seg:'Particular', city:'Medellín · Manrique', veh:'Renault Logan 2015', pay:'Contado', auth:false},
  C010:{name:'Cliente Demo C', seg:'Particular', city:'Itagüí · Ditaires', veh:'Mazda 2 2020', pay:'Contado', auth:true},
  C011:{name:'Taller Demo E', seg:'Taller', city:'Medellín · Guayabal', veh:'Servicio 24 horas · grúa y mecánica rápida', pay:'Contado', auth:true},
};
// Backend roles for customers (usuarios.rol) -> customer type in the portal.
// Each type opens only its own view: cliente_taller -> #talleres, cliente_particular -> #particulares.
const CLIENT_ROLES = Object.freeze({cliente_taller: 'taller', cliente_particular: 'particular'});
const CLIENT_VIEW = Object.freeze({taller: 'talleres', particular: 'particulares'});
// Staff logged in with a backend role that is not a customer role (asesor, bodega, ...).
let staffUser = null;
// Historial ilustrativo de ventas de Taller Demo A (VTA-01)
const SEED_ORDERS = [
  {id:'V035', client:'C001', date:'23 sep 2026', lines:[{sku:'MO-202', qty:4}], total:1680000, status:3, pay:'Crédito 30 días', channel:'Histórico'},
  {id:'V007', client:'C001', date:'17 ago 2026', lines:[{sku:'RE-501', qty:2}], total:950000, status:3, pay:'Crédito 30 días', channel:'Histórico'},
  {id:'V034', client:'C001', date:'24 jul 2026', lines:[{sku:'MO-201', qty:4}], total:168000, status:3, pay:'Crédito 30 días', channel:'Histórico'},
  {id:'V010', client:'C001', date:'15 jul 2026', lines:[{sku:'FI-601', qty:3}], total:177000, status:3, pay:'Crédito 30 días', channel:'Histórico'},
];
const CAMPAIGNS = {'CMP-01':'Vacaciones: revisa tus frenos','CMP-02':'Lluvias: baterías','CMP-03':'Descuentos por volumen para talleres','CMP-04':'Perfil de Google','CMP-05':'Contenido orgánico'};
const SEED = [
  {id:'S-101', ch:'WhatsApp', client:'C004', origin:'Difusión WhatsApp talleres', cmp:'CMP-03', motive:'Solicitud de cotización', arrived:8*60+52, sku:'FI-602', qty:4, msgs:['Buenos días, necesito 4 filtros de combustible para Sail. ¿Me los mandan en la ruta de las 10?']},
  {id:'S-102', ch:'Instagram', client:null, origin:'Pauta Instagram', cmp:'CMP-02', motive:'Consulta de compatibilidad', arrived:-(2*60+20), sku:'EL-401', qty:1, veh:'Kia Picanto 2019', msgs:['Hola, ¿qué batería le sirve a un Picanto 2019? ¿Precio?'], night:true},
  {id:'S-103', ch:'WhatsApp', client:'C006', origin:'Pauta Instagram', cmp:'CMP-01', motive:'Solicitud de cotización', arrived:-(2*60+1), sku:'FR-102', qty:2, msgs:['Buenas noches. Vi la publicación de frenos. ¿Discos para Sandero 2016? Los necesito mañana.'], night:true},
  {id:'S-104', ch:'Teléfono', client:'C001', origin:'Cliente recurrente', cmp:null, motive:'Consulta de disponibilidad', arrived:8*60+31, sku:'FR-101', qty:6, msgs:['Llamada: Contacto Demo A pregunta si hay 6 juegos de pastillas para Mazda 3. Tiene un carro en el elevador.']},
  {id:'S-105', ch:'Facebook', client:null, origin:'No registrado', cmp:null, motive:'Consulta de precio', arrived:9*60+5, sku:'MO-202', qty:1, veh:'Chevrolet Sail 2015', msgs:['¿Cuánto vale el kit de repartición para Sail 2015?']},
  {id:'S-106', ch:'WhatsApp', client:'C010', origin:'Perfil de Google', cmp:'CMP-04', motive:'Solicitud de cotización', arrived:7*60+58, sku:'FR-101', qty:1, msgs:['Hola, me suenan los frenos del Mazda 2. ¿Tienen pastillas delanteras?']},
  {id:'S-107', ch:'Correo', client:'C005', origin:'Cliente recurrente', cmp:null, motive:'Solicitud de cotización', arrived:8*60+10, sku:'RE-501', qty:1, msgs:['Cotización: 1 radiador Spark GT mecánico. Factura a nombre de Taller Demo D.']},
  {id:'S-108', ch:'Mostrador', client:'C011', origin:'Cliente recurrente', cmp:null, motive:'Solicitud de cotización', arrived:9*60+10, sku:'SU-301', qty:2, msgs:['Mostrador: piden 2 amortiguadores delanteros Logan 2014, pagan de contado.']},
];
const LOSS = ['Precio','Compró a competidor','Respuesta tardía','Sin seguimiento','Sin disponibilidad','Otro'];
const SLA = 60, VOL_QTY = 4, VOL_DISC = 0.05, SHIP_PART = 8000;
const BASE = {conv:45.8, fast:18.8, attr:22.6, ident:74.0};
const ADVISORS = ['Asesor Demo A', 'Asesor Demo B'];
const FAQ = [
  {
    "t": "Cotizaciones",
    "q": "¿Cómo pido una cotización?",
    "a": [
      "Desde el botón Pedir cotización, con el repuesto y la marca, modelo y año."
    ]
  },
  {
    "t": "Cotizaciones",
    "q": "¿Cuánto tardan en responder?",
    "a": [
      "Meta del piloto: máximo 60 minutos en horario de atención."
    ]
  },
  {
    "t": "Cotizaciones",
    "q": "¿Qué pasa si escribo fuera de horario?",
    "a": [
      "La solicitud se registra para el siguiente día hábil en la demo."
    ]
  },
  {
    "t": "Compatibilidad",
    "q": "¿Cómo sé si el repuesto le sirve a mi carro?",
    "a": [
      "Se verifican marca, modelo y año antes de cotizar."
    ]
  },
  {
    "t": "Cotizaciones",
    "q": "¿El producto cotizado queda reservado?",
    "a": [
      "En la demo pasa a En proceso de venta. Vigencia pendiente de confirmación."
    ]
  },
  {
    "t": "Pagos",
    "q": "¿Qué medios de pago reciben?",
    "a": [
      "Por confirmar. Los pagos de esta versión son simulados."
    ]
  },
  {
    "t": "Entregas",
    "q": "¿Hacen domicilios?",
    "a": [
      "Cobertura y valor sujetos a confirmación."
    ]
  },
  {
    "t": "Entregas",
    "q": "¿Cuándo llega mi pedido?",
    "a": [
      "Depende de la ruta. Horarios y cobertura por validar."
    ]
  },
  {
    "t": "Garantías y devoluciones",
    "q": "¿Tienen garantía?",
    "a": [
      "Condiciones y plazo pendientes de validación."
    ]
  },
  {
    "t": "Garantías y devoluciones",
    "q": "¿Puedo cambiar o devolver un producto?",
    "a": [
      "Condiciones de cambio y devolución por definir."
    ]
  },
  {
    "t": "Cotizaciones",
    "q": "¿Cuánto cuesta el repuesto?",
    "a": [
      "Depende de la referencia y del vehículo. Precio y disponibilidad se confirman al cotizar."
    ]
  },
  {
    "t": "Entregas",
    "q": "¿Cómo sé en qué estado va mi pedido?",
    "a": [
      "La demo muestra confirmación, reparto y entrega."
    ]
  },
  {
    "t": "Crédito",
    "q": "¿Hay precio por volumen para talleres?",
    "a": [
      "Escalas y condiciones por confirmar; la demo incluye una propuesta."
    ]
  },
  {
    "t": "Crédito",
    "q": "¿Puedo comprar a crédito?",
    "a": [
      "Para talleres aprobados, sujeto a cupo y condiciones por validar."
    ]
  },
  {
    "t": "Pagos",
    "q": "¿Puedo pagar en línea o volver a pedir lo mismo?",
    "a": [
      "El pago y la repetición de pedidos se pueden simular; los medios reales están pendientes."
    ]
  }
];


const zig = (x0, x1, yA, yB, step) => { const pts = []; for (let x = x0, i = 0; x <= x1; x += step, i++) pts.push(`${x},${i % 2 ? yB : yA}`); return pts.join(' '); };
const ART = {
  'FR-101': () => `<g transform="translate(0,-10)"><path class="d" d="M42 52 Q100 22 158 52 L153 66 Q100 40 47 66 Z"/><path class="m" d="M52 64 Q100 42 148 64 L142 84 Q100 66 58 84 Z"/></g><g transform="translate(0,28)"><path class="d" d="M42 52 Q100 22 158 52 L153 66 Q100 40 47 66 Z"/><path class="m" d="M52 64 Q100 42 148 64 L142 84 Q100 66 58 84 Z"/></g><rect class="a" x="146" y="46" width="14" height="6" rx="3"/>`,
  'FR-102': () => `<circle class="m" cx="100" cy="66" r="50"/><circle class="s" cx="100" cy="66" r="37" stroke-width="10" stroke-dasharray="3 8"/><circle class="d" cx="100" cy="66" r="22"/><circle class="m" cx="100" cy="66" r="8"/>${[0,72,144,216,288].map((a) => `<circle class="bg" cx="${(100 + 15 * Math.cos(a * Math.PI / 180)).toFixed(1)}" cy="${(66 + 15 * Math.sin(a * Math.PI / 180)).toFixed(1)}" r="2.6"/>`).join('')}`,
  'MO-201': () => `<rect class="m" x="68" y="36" width="64" height="80" rx="9"/>${[78,90,102,114,126].map((x) => `<rect class="d" x="${x - 2}" y="58" width="3" height="54" rx="1.5" opacity=".35"/>`).join('')}<rect class="a" x="68" y="44" width="64" height="12"/><ellipse class="d" cx="100" cy="36" rx="32" ry="7"/><rect class="bg" x="82" y="72" width="36" height="22" rx="3" opacity=".85"/>`,
  'MO-202': () => `<rect class="s" x="38" y="32" width="124" height="74" rx="37" stroke-width="10"/><rect class="sm" x="38" y="32" width="124" height="74" rx="37" stroke-width="4" stroke-dasharray="3 3"/><circle class="m" cx="75" cy="69" r="25"/><circle class="d" cx="75" cy="69" r="9"/><circle class="a" cx="133" cy="69" r="14"/><circle class="d" cx="133" cy="69" r="5"/>`,
  'SU-301': () => `<ellipse class="d" cx="100" cy="22" rx="24" ry="6"/><rect class="m" x="96" y="22" width="8" height="40" rx="2"/><rect class="d" x="87" y="60" width="26" height="50" rx="5"/><polyline class="sa" stroke-width="5" points="76,32 124,40 76,48 124,56 76,64 124,72 76,80 124,88"/><circle class="m" cx="100" cy="114" r="7"/><circle class="bg" cx="100" cy="114" r="3"/>`,
  'SU-302': () => `<rect class="m" x="26" y="76" width="50" height="14" rx="7"/><rect class="d" x="60" y="70" width="62" height="26" rx="13"/><ellipse class="d" cx="122" cy="58" rx="15" ry="8"/><circle class="m" cx="122" cy="72" r="17"/><rect class="m" x="117" y="24" width="10" height="34" rx="2"/>${[30,36,42,48].map((y) => `<rect class="d" x="117" y="${y}" width="10" height="1.6" opacity=".6"/>`).join('')}`,
  'EL-401': () => `<rect class="m" x="62" y="26" width="16" height="14" rx="2"/><rect class="m" x="122" y="26" width="16" height="14" rx="2"/><rect class="d" x="48" y="38" width="104" height="78" rx="7"/><rect class="m" x="48" y="38" width="104" height="12" rx="5"/><rect class="a" x="62" y="62" width="76" height="34" rx="5"/><text class="t" x="100" y="85" text-anchor="middle">12V</text>`,
  'EL-402': () => `<rect class="d" x="124" y="34" width="30" height="12" rx="6"/><rect class="d" x="44" y="88" width="30" height="12" rx="6"/><circle class="m" cx="96" cy="68" r="42"/><circle class="s" cx="96" cy="68" r="31" stroke-width="7" stroke-dasharray="4 5"/><circle class="d" cx="96" cy="68" r="13"/><circle class="a" cx="96" cy="68" r="6"/><rect class="a" x="58" y="30" width="18" height="10" rx="2"/>`,
  'RE-501': () => `<rect class="d" x="38" y="28" width="124" height="90" rx="5"/><rect class="m" x="47" y="37" width="106" height="72"/><line class="s" x1="47" y1="73" x2="153" y2="73" stroke-width="72" stroke-dasharray="1.6 4"/><circle class="a" cx="150" cy="28" r="8"/><rect class="d" x="160" y="46" width="16" height="11" rx="4"/><rect class="d" x="24" y="90" width="16" height="11" rx="4"/>`,
  'RE-502': () => `<ellipse class="d" cx="100" cy="74" rx="48" ry="14"/><ellipse class="m" cx="100" cy="70" rx="48" ry="14"/><rect class="m" x="84" y="40" width="32" height="30"/><ellipse class="a" cx="100" cy="40" rx="20" ry="6"/><polyline class="sa" stroke-width="4" points="88,86 112,92 88,98 112,104 88,110"/>`,
  'FI-601': () => `<rect class="d" x="32" y="38" width="136" height="70" rx="10"/><rect class="m" x="40" y="46" width="120" height="54" rx="4"/><polyline class="s" stroke-width="2" points="${zig(42, 158, 48, 98, 6)}"/><rect class="a" x="32" y="38" width="22" height="70" rx="10" opacity=".9"/>`,
  'FI-602': () => `<rect class="d" x="40" y="62" width="30" height="14" rx="5"/><rect class="d" x="130" y="62" width="30" height="14" rx="5"/><rect class="m" x="66" y="48" width="68" height="42" rx="18"/><rect class="a" x="92" y="48" width="16" height="42"/><path class="sa" stroke-width="4" d="M78 106 H122 M113 99 L122 106 L113 113"/>`,
};

// ===== Núcleo común Carsystem (estado, reglas, inventario por unidad) =====
// Mantiene las reglas del prototipo V1.2. Solo cambia la presentación.
// replaceChildren nativo escribe "null" si recibe null: se filtran los vacíos (error visible en V1.2).
const _rc = Element.prototype.replaceChildren; Element.prototype.replaceChildren = function (...k) { return _rc.apply(this, k.flat().filter((x) => x !== null && x !== undefined && x !== false)); };
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const el = (tag, attrs = {}, ...kids) => { const n = document.createElement(tag); for (const [k, v] of Object.entries(attrs || {})) { if (k === 'class') n.className = v; else if (k === 'html') n.innerHTML = v; else if (k.startsWith('on') && typeof v === 'function') n.addEventListener(k.slice(2), v); else if (v !== null && v !== undefined && v !== false) n.setAttribute(k, v === true ? '' : v); } for (const c of kids.flat()) { if (c === null || c === undefined || c === false) continue; n.append(c.nodeType ? c : document.createTextNode(String(c))); } return n; };
const cop = (v) => '$' + Math.round(v).toLocaleString('es-CO');
const pct = (v) => (Math.round(v * 10) / 10).toLocaleString('es-CO', {minimumFractionDigits: 1}) + ' %';
const bySku = (s) => PRODUCTS.find((p) => p.sku === s);
const ICON = {
  search:'<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>', cart:'<path d="M3 4h2l2.4 11.2a2 2 0 0 0 2 1.6h7.7a2 2 0 0 0 2-1.5L21 8H6.2"/><circle cx="10" cy="20" r="1.3"/><circle cx="17" cy="20" r="1.3"/>',
  user:'<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>', chat:'<path d="M21 12a8 8 0 0 1-11.7 7.1L4 20l1-4.9A8 8 0 1 1 21 12z"/>',
  wa:'<path d="M3 21l1.6-4.6A8.5 8.5 0 1 1 8 19.6L3 21z"/><path d="M9 10c.5 2 2 3.5 4 4l1.2-1.2 2 .8-.5 2c-3.6 0-7.5-3.9-7.5-7.5l2-.5.8 2L9 10z"/>',
  phone:'<path d="M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1.9.4 1.8.7 2.7a2 2 0 0 1-.5 2.1L8 9.8a16 16 0 0 0 6 6l1.3-1.3a2 2 0 0 1 2.1-.4c.9.3 1.8.6 2.7.7a2 2 0 0 1 1.7 2z"/>',
  truck:'<path d="M3 6h11v10H3zM14 9h4l3 3v4h-7"/><circle cx="7" cy="18" r="1.8"/><circle cx="17" cy="18" r="1.8"/>', box:'<path d="M21 8 12 3 3 8v8l9 5 9-5z"/><path d="m3 8 9 5 9-5M12 13v8"/>',
  grid:'<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/>',
  inbox:'<path d="M3 13h5l1.5 3h5L16 13h5"/><path d="M5 5h14l2 8v6H3v-6z"/>', doc:'<path d="M6 3h9l4 4v14H6z"/><path d="M14 3v5h5M9 13h7M9 17h5"/>', clock:'<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  lock:'<rect x="5" y="11" width="14" height="10" rx="1.5"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>', barcode:'<path d="M4 5v14M7 5v14M10 5v14M14 5v14M16 5v14M20 5v14"/>', follow:'<path d="M4 12h12M12 6l6 6-6 6"/><path d="M20 4v16"/>',
  chart:'<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>', megaphone:'<path d="M3 10v4h3l7 4V6L6 10z"/><path d="M17 9a4 4 0 0 1 0 6"/>', check:'<path d="m5 12 5 5 9-11"/>', x:'<path d="M6 6l12 12M18 6 6 18"/>',
  arrow:'<path d="M5 12h14M13 6l6 6-6 6"/>', shield:'<path d="M12 3 4 6v6c0 5 3.5 8 8 9 4.5-1 8-4 8-9V6z"/>', star:'<path d="m12 3 2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1L3.2 9.5l6.1-.9z"/>',
  filter:'<path d="M3 5h18l-7 8v6l-4 2v-8z"/>', bolt:'<path d="M13 2 4 14h7l-1 8 9-12h-7z"/>', gear:'<circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M4.2 4.2l2.1 2.1M17.7 17.7l2.1 2.1M2 12h3M19 12h3M4.2 19.8l2.1-2.1M17.7 6.3l2.1-2.1"/>',
  menu:'<path d="M4 7h16M4 12h16M4 17h16"/>', reserve:'<path d="M6 3h12v18l-6-4-6 4z"/>', car:'<path d="M5 16V11l2-5h10l2 5v5"/><path d="M3 16h18v3H3z"/><circle cx="7.5" cy="13" r="1"/><circle cx="16.5" cy="13" r="1"/>',
};
const icon = (name, size = 18) => { const s = el('span', {class:'ico', 'aria-hidden':'true'}); s.innerHTML = `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">${ICON[name] || ''}</svg>`; return s; };

// ---------- Tiempo simulado y reglas de atención ----------
const SIM_TIMES = [['9:15', 'Lun 9 nov · 9:15 a. m.'], ['13:50', 'Lun 9 nov · 1:50 p. m.'], ['21:40', 'Lun 9 nov · 9:40 p. m. (cerrado)']];
let nowMin = 9 * 60 + 15;
const isOpen = () => nowMin >= 8 * 60 && nowMin < 18 * 60;
const hhmm = (m) => { const d = ((m % 1440) + 1440) % 1440, h = Math.floor(d / 60), mm = String(d % 60).padStart(2, '0'); return `${((h + 11) % 12) + 1}:${mm} ${h < 12 ? 'a. m.' : 'p. m.'}`; };
const route = () => nowMin < 9 * 60 + 15 ? 'ruta de las 10:00 a. m. de hoy' : nowMin < 14 * 60 ? 'ruta de las 3:00 p. m. de hoy' : 'ruta de las 10:00 a. m. de mañana';
const stockState = (p) => { const n = avail(p.sku); return n === 0 ? ['Agotado', 'bad'] : n <= p.min ? [`Pocas unidades (${n})`, 'warn'] : [`Disponible (${n})`, 'ok']; };
const fitsVehicle = (p, marca, modelo, anio) => { if (p.fits === 'confirmar') return 'confirmar'; return p.fits.some(([b, m, a, z]) => b === marca && m === modelo && (!anio || (anio >= a && anio <= z))); };
let toastT; const toast = (t, tone) => { const n = $('#toast'); if (!n) return; n.textContent = t; n.dataset.tone = tone || ''; n.hidden = false; clearTimeout(toastT); toastT = setTimeout(() => { n.hidden = true; }, 3600); };
const chip = (text, tone = '', extra = '') => el('span', {class:`chip ${tone ? 'chip-' + tone : ''} ${extra}`.trim()}, text);

// ---------- Fotografía ilustrativa (SVG propio; cada propuesta define su estudio por CSS) ----------
const GENERIC_IMG = 'src/img/producto-generico.jpg';
function photo(sku, small) {
  const p = bySku(sku); const box = el('div', {class:'ph' + (small ? ' ph-sm' : ''), role:'img', 'aria-label': `Imagen de ${p ? p.name : sku}`});
  // p.imagen viene de inventario.imagen (/api/catalogo). Vacía o rota: imagen genérica.
  const img = el('img', {src: (p && p.imagen) || GENERIC_IMG, alt:'', loading:'lazy'});
  img.addEventListener('error', () => { if (!img.src.endsWith(GENERIC_IMG)) img.src = GENERIC_IMG; });
  box.append(img);
  if (!small && !(p && p.imagen)) box.append(el('span', {class:'tag'}, 'Imagen genérica'));
  return box;
}
function barcode(code) {
  let x = 10, bars = '';
  const bar = (w) => { bars += `<rect x="${x}" y="4" width="${w}" height="48"/>`; x += w; };
  const gap = (w) => { x += w; };
  bar(2); gap(1); bar(1); gap(1);
  for (const ch of code) { const n = ch.charCodeAt(0) * 7 + 13; for (let k = 0; k < 3; k++) { bar(((n >> (k * 2)) & 3) % 3 + 1); gap(((n >> (k * 2 + 1)) & 1) + 1); } }
  bar(2); gap(1); bar(1); gap(1); bar(2);
  return `<svg viewBox="0 0 ${x + 10} 56" preserveAspectRatio="none" aria-hidden="true"><g fill="#111">${bars}</g></svg>`;
}

// ---------- Estado ----------
Object.assign(CAMPAIGNS, {'WA-TALLER-DIFUSION':'Difusión WhatsApp talleres','IG-PART-FRENOS':'Pauta Instagram frenos','GG-TODOS-PERFIL':'Perfil de Google'});
const ST = ['Disponible', 'En proceso de venta', 'Vendido', 'En reparto', 'Recibido'];
// Colores de estado dentro de la paleta corporativa (el V1.2 usaba un morado externo para "En reparto").
const ST_TONE = {'Disponible':'ok', 'En proceso de venta':'warn', 'Vendido':'navy', 'En reparto':'steel', 'Recibido':'mute'};
const ST_NOTE = {'Disponible':'En bodega, listo para vender', 'En proceso de venta':'Reservado por una cotización', 'Vendido':'Venta concretada, por entregar', 'En reparto':'Entregado al transportador', 'Recibido':'Con soporte de entrega'};
const FROM = {'En proceso de venta':['Disponible'], 'Vendido':['En proceso de venta', 'Disponible'], 'En reparto':['Vendido'], 'Recibido':['En reparto'], 'Disponible':['En proceso de venta']};
const STAGES = ['Pagado', 'En alistamiento', 'En ruta', 'Entregado'];

let state, serial;
function freshState() {
  state = {
    items: SEED.map((s) => ({...s, msgs: s.msgs.map((t) => ({from:'cliente', t})), status:'Nueva', respondedAt:null, quote:null, result:null, loss:null, autoAck: !!s.night})),
    orders: SEED_ORDERS.map((o) => ({...o, lines: o.lines.map((l) => ({...l}))})), units: [], cart: [], user: null, credit: {},
  };
  serial = {}; nowMin = 9 * 60 + 15;
  PRODUCTS.forEach((p) => { for (let i = 0; i < p.stock; i++) newUnit(p.sku, 'Conteo físico'); });
  // Ejemplos del V1.2 para que se vean los cinco estados
  moveUnits('FR-102', 2, 'En proceso de venta', 'S-103', 'Cotización enviada');
  moveUnits('FI-602', 4, 'Vendido', 'V-M118', 'Venta en mostrador · Taller Demo C');
  moveUnits('RE-501', 1, 'Vendido', 'V-M117', 'Venta · Taller Demo D'); moveUnits('RE-501', 1, 'En reparto', 'V-M117', 'Despacho', {extra:{carrier:'Ruta 10:00 a. m.'}});
  moveUnits('MO-202', 2, 'Vendido', 'V-M115', 'Venta · Taller Demo A'); moveUnits('MO-202', 2, 'En reparto', 'V-M115', 'Despacho', {extra:{carrier:'Ruta 3:00 p. m.'}}); moveUnits('MO-202', 2, 'Recibido', 'V-M115', 'Entrega', {extra:{soporte:'Guía RT-0412 · firma de Contacto Demo A'}});
}
const stamp = () => `9 nov · ${hhmm(nowMin)}`;
function newUnit(sku, by) { serial[sku] = (serial[sku] || 0) + 1; const u = {code:`${sku}-${String(serial[sku]).padStart(4, '0')}`, sku, status:'Disponible', ref:null, hist:[{t: by === 'Conteo físico' ? '30 sep' : stamp(), s:'Disponible', by}]}; state.units.push(u); return u; }
// Existencias del backend (inventario.stock_fisico) si se cargaron; si no, las unidades de la demo.
const avail = (sku) => { const p = bySku(sku); return p && p.stockDb != null ? p.stockDb : state.units.filter((u) => u.sku === sku && u.status === 'Disponible').length; };
const unitsBy = (sku, status, ref) => state.units.filter((u) => u.sku === sku && u.status === status && (ref === undefined || u.ref === ref));
function setStatus(u, to, ref, by, extra = {}) { u.status = to; u.ref = to === 'Disponible' ? null : (ref ?? u.ref); Object.assign(u, extra); u.hist.push({t: stamp(), s: to, by: by + (u.ref ? ` · ${u.ref}` : '') + (extra.soporte ? ` · ${extra.soporte}` : '') + (extra.carrier ? ` · ${extra.carrier}` : '')}); }
function moveUnits(sku, qty, to, ref, by, opts = {}) {
  const froms = opts.from ? [opts.from] : FROM[to], matchRef = opts.ref ?? ref;
  const ok = (u) => u.sku === sku && froms.includes(u.status) && (u.status === 'Disponible' || (matchRef ? u.ref === matchRef : u.status !== 'En proceso de venta'));
  const pick = state.units.filter(ok).sort((a, b) => froms.indexOf(a.status) - froms.indexOf(b.status)).slice(0, qty);
  pick.forEach((u) => setStatus(u, to, ref, by, opts.extra || {}));
  return pick.length;
}

// ---------- Persistencia de la demo (solo en este navegador) ----------
// Si los dos portales se abren desde la misma carpeta, comparten la demo: una cotización del
// portal comercial aparece en la bandeja del administrativo. En Artifacts cada página va por separado.
const STORE = 'carsystem-demo-v2';
const App = { render: () => {}, area: 'public' };
function save() { try { localStorage.setItem(STORE, JSON.stringify({v:2, nowMin, serial, items: state.items, orders: state.orders, units: state.units, cart: state.cart, credit: state.credit})); } catch (e) { /* almacenamiento no disponible: la demo sigue en memoria */ } }
function load() {
  freshState();
  try { const raw = localStorage.getItem(STORE); if (!raw) return; const d = JSON.parse(raw); if (d.v !== 2) return; Object.assign(state, {items:d.items, orders:d.orders, units:d.units, cart:d.cart || [], credit:d.credit || {}}); serial = d.serial || serial; nowMin = d.nowMin ?? nowMin; } catch (e) { freshState(); }
}
function commit() { save(); App.render(); }
function resetDemo() { const keepUser = state.user; try { localStorage.removeItem(STORE); } catch (e) {} freshState(); state.user = keepUser; save(); App.render(); toast('Demo reiniciada con los datos originales.'); }
window.addEventListener('storage', (e) => { if (e.key === STORE) { const keepCart = state.cart, keepUser = state.user; load(); state.user = keepUser; if (App.area === 'public') state.cart = keepCart; App.render(); } });

// ---------- Precios (reglas del piloto) ----------
const isTaller = () => state.user && state.user.type === 'taller';
const unitPrice = (p, qty, taller = isTaller()) => taller && qty >= VOL_QTY ? Math.round(p.price * (1 - VOL_DISC)) : p.price;
function totals(lines = state.cart) {
  const sub = lines.reduce((s, l) => s + unitPrice(bySku(l.sku), l.qty) * l.qty, 0), list = lines.reduce((s, l) => s + bySku(l.sku).price * l.qty, 0);
  const ship = lines.length ? (isTaller() ? 0 : SHIP_PART) : 0;
  return {sub, save: list - sub, ship, total: sub + ship};
}
const creditUsed = (u) => u ? (state.credit[u.email] ?? u.used ?? 0) : 0;

// ---------- Pedidos ----------
function advanceOrder(o) {
  o.status = Math.min(3, o.status + 1);
  if (o.status === 2) o.lines.forEach((l) => moveUnits(l.sku, l.qty, 'En reparto', o.id, 'Despacho', {extra:{carrier: o.route ? o.route.replace('ruta de las ', 'Ruta ') : 'Ruta'}}));
  if (o.status === 3) o.lines.forEach((l) => moveUnits(l.sku, l.qty, 'Recibido', o.id, 'Entrega', {extra:{soporte:`Firma digital del cliente · guía ${o.id}-G`}}));
  toast(`Pedido ${o.id}: ${STAGES[o.status]}. ${o.status >= 2 ? 'Inventario actualizado. ' : ''}Aviso al cliente por WhatsApp (simulado).`);
  commit();
}
function tracker(o) { return el('ol', {class:'track', 'aria-label':`Estado: ${STAGES[o.status]}`}, ...STAGES.map((s, i) => el('li', {class: i < o.status ? 'done' : i === o.status ? 'on' : ''}, el('i', {}), el('span', {}, s)))); }

// ---------- Solicitudes y tiempos de respuesta ----------
const waited = (it) => (it.respondedAt ?? nowMin) - Math.max(it.arrived, it.night || it.arrived < 8 * 60 ? 8 * 60 : it.arrived);
const whoOf = (it) => it.client ? CLIENTS[it.client].name : it.who || 'Cliente sin identificar';
const visible = () => state.items.filter((it) => it.arrived <= nowMin || it.night);
function slaInfo(it) {
  if (it.status === 'Pedido') return {text:'Pagado · alistar', tone:'ok', key:'pedido'};
  if (it.status !== 'Nueva') { const w = waited(it); return {text:`Respondida en ${w} min`, tone: w <= SLA ? 'ok' : 'bad', key:'resp', w}; }
  if (it.arrived > nowMin) return null;
  if (!isOpen() && (it.night || it.arrived >= 18 * 60 || it.arrived < 8 * 60 || it.autoAck)) return {text:'Acuse automático enviado', tone:'steel', key:'ack'};
  const w = Math.max(0, waited(it)), tone = w < SLA / 2 ? 'ok' : w <= SLA ? 'warn' : 'bad';
  return {text: w <= SLA ? `${SLA - w} min para la meta` : `Vencida hace ${w - SLA} min`, tone, key: tone === 'ok' ? 'ontime' : tone === 'warn' ? 'due' : 'late', w};
}
const slaChip = (it) => { const s = slaInfo(it); return s ? chip(s.text, s.tone) : null; };
function kpis() {
  const resp = state.items.filter((i) => i.respondedAt !== null), fast = resp.filter((i) => waited(i) <= SLA).length;
  const closed = state.items.filter((i) => i.status === 'Cerrada'), won = closed.filter((i) => i.result === 'Ganada').length;
  const vis = visible(), ident = vis.filter((i) => i.client || i.who).length, withOrigin = vis.filter((i) => i.cmp).length;
  const web = state.orders.filter((o) => o.channel === 'Web');
  return {
    fast: {label:'Respondidas en 60 min o menos', val: resp.length ? fast / resp.length * 100 : null, base: BASE.fast, goal: 50, n: resp.length},
    conv: {label:'Conversión de las cerradas', val: closed.length ? won / closed.length * 100 : null, base: BASE.conv, goal: 52, n: closed.length},
    attr: {label:'Solicitudes con origen registrado', val: vis.length ? withOrigin / vis.length * 100 : null, base: BASE.attr, goal: 50, n: vis.length},
    ident: {label:'Solicitudes con cliente identificado', val: vis.length ? ident / vis.length * 100 : null, base: BASE.ident, goal: 90, n: vis.length},
    web: {label:'Ventas digitales hoy', count: web.length, total: web.reduce((s, o) => s + o.total, 0)},
    avgResp: resp.length ? Math.round(resp.reduce((s, i) => s + waited(i), 0) / resp.length) : null,
    closed, won, resp, vis,
  };
}

// ---------- Superposiciones comunes (modal, panel lateral, aviso) ----------
function mountOverlays() {
  document.body.append(
    el('div', {class:'scrim', id:'scrim', hidden:true}),
    el('aside', {class:'drawer', id:'drawer', 'aria-labelledby':'h-drawer', hidden:true},
      el('div', {class:'drawer-head'}, el('h2', {id:'h-drawer'}, 'Su carrito'), el('button', {class:'x', type:'button', id:'drawer-x', 'aria-label':'Cerrar carrito'}, '×')),
      el('div', {class:'drawer-body', id:'drawer-body'}), el('div', {class:'drawer-foot', id:'drawer-foot'})),
    el('div', {class:'modal', id:'modal', role:'dialog', 'aria-modal':'true', 'aria-labelledby':'modal-title', hidden:true},
      el('div', {class:'modal-box'}, el('div', {class:'modal-head'}, el('h2', {id:'modal-title'}, '—'), el('button', {class:'x', type:'button', id:'modal-x', 'aria-label':'Cerrar'}, '×')), el('div', {class:'modal-body', id:'modal-body'}))),
    el('div', {class:'toast', id:'toast', role:'status', hidden:true}));
  $('#drawer-x').addEventListener('click', closeDrawer);
  $('#modal-x').addEventListener('click', () => { state.pending = null; closeModal(); });
  $('#scrim').addEventListener('click', () => { closeDrawer(); closeModal(); });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') { closeDrawer(); closeModal(); } });
}
const openDrawer = () => { $('#scrim').hidden = false; $('#drawer').hidden = false; $('#drawer-x').focus(); };
const closeDrawer = () => { $('#drawer').hidden = true; if ($('#modal').hidden) $('#scrim').hidden = true; };
function openModal(title, nodes, wide) { $('#modal-title').textContent = title; $('#modal-body').replaceChildren(...nodes.filter(Boolean)); $('#modal').classList.toggle('wide', !!wide); $('#scrim').hidden = false; $('#modal').hidden = false; const f = $('#modal-body').querySelector('input:not([type=hidden]):not([disabled]), select, button'); if (f) f.focus(); }
function closeModal() { $('#modal').hidden = true; if ($('#drawer').hidden) $('#scrim').hidden = true; }

// Selector de hora simulada (toda propuesta lo ofrece en su panel de demostración)
function bindSimTime(sel) {
  const s = $(sel); if (!s) return;
  s.replaceChildren(...SIM_TIMES.map(([v, t]) => el('option', {value:v}, t)));
  const cur = SIM_TIMES.find(([v]) => { const [h, m] = v.split(':').map(Number); return h * 60 + m === nowMin; }); if (cur) s.value = cur[0];
  s.addEventListener('change', (e) => { const [h, m] = e.target.value.split(':').map(Number); nowMin = h * 60 + m; commit(); if (typeof chatStart === 'function' && $('#chat-body')) chatStart(); });
}

// Íconos declarativos en el marcado: <span data-ico="cart"></span>
function hydrateIcons(root = document) { $$('[data-ico]', root).forEach((n) => { if (!n.querySelector('.ico')) n.prepend(icon(n.dataset.ico, Number(n.dataset.size) || 18)); }); }

// Rutas por hash: <section data-view="x"> y enlaces [data-nav="x"]
// guard(v) returns the view to show instead of v (or v itself when allowed).
function router(views, onChange, guard) {
  const go = () => {
    const h = location.hash.slice(1).split('?')[0];
    let v = views.includes(h) ? h : views[0];
    if (guard) { const g = guard(v); if (g !== v) { v = g; history.replaceState(null, '', '#' + v); } }
    $$('section[data-view], div[data-view]').forEach((s) => { s.hidden = s.dataset.view !== v; });
    $$('[data-nav]').forEach((a) => { if (a.dataset.nav === v) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current'); });
    document.body.dataset.page = v; window.scrollTo(0, 0); if (onChange) onChange(v);
  };
  window.addEventListener('hashchange', go); go();
  return go;
}

const SKIN = {
  views: ['inicio', 'catalogo', 'talleres', 'particulares', 'pedidos', 'ayuda'],
  featured: ['FR-102', 'SU-301', 'EL-401', 'MO-202'],
  productCard(p) {
    const [txt, tone] = stockState(p);
    return el('article', {class:'pc', tabindex:'0', onclick: () => productDetail(p.sku), onkeydown: (e) => { if (e.key === 'Enter') productDetail(p.sku); }},
      photo(p.sku),
      el('div', {class:'pc-body'},
        el('div', {class:'pc-meta'}, el('span', {class:'mono'}, `${p.sku} · ${p.brand}`), chip(txt, tone)),
        el('h3', {}, p.name), el('div', {class:'spec'}, p.spec),
        el('div', {class:'pc-foot'}, el('div', {class:'price num'}, cop(p.price), el('small', {}, `Taller ${VOL_QTY}+: ${cop(unitPrice(p, VOL_QTY, true))}`)), addBtn(p, 1, 'btn btn-line btn-sm', 'Agregar')),
        el('div', {class:'compat'}, fitNote(p))));
  },
  categoryTile(c) { return el('button', {class:'cat', type:'button', onclick: () => goCat(c.name)}, photo(c.sku), el('div', {}, el('b', {}, c.name), el('span', {}, c.note))); },
  render() {
    if ($('#p-featured')) $('#p-featured').replaceChildren(...['FR-101', 'FI-601'].map((s) => SKIN.productCard(bySku(s))));
    const st = $('#hero-stage'); if (st && !st.childElementCount) { st.append(photo('FR-102'), el('div', {class:'hero-spec'}, el('span', {}, 'Ref. FR-102 · Frenotec'), el('b', {}, 'Disco de freno ventilado'), el('span', {}, '259 mm · garantía 6 meses'))); }
  },
};
// ===== Motor del portal comercial (B2B + B2C) =====
// Cada propuesta aporta SKIN = {views, productCard, categoryTile, ...} y su propio marcado.
App.area = 'public';
const CATS = [
  {name:'Frenos', sku:'FR-102', note:'Pastillas y discos'}, {name:'Motor', sku:'MO-202', note:'Distribución y sincronización'},
  {name:'Suspensión', sku:'SU-301', note:'Amortiguadores y rótulas'}, {name:'Eléctrico', sku:'EL-401', note:'Baterías y alternadores'},
  {name:'Refrigeración', sku:'RE-501', note:'Radiadores y termostatos'}, {name:'Filtros', sku:'FI-601', note:'Aceite, aire y combustible'},
];
const F = {marca:'', modelo:'', anio:'', cat:'', q:'', sort:'rel', stock:false, brands:new Set()};
const campaignCodes = {'WA-TALLER-DIFUSION':'Difusión WhatsApp talleres','IG-PART-FRENOS':'Pauta Instagram frenos','GG-TODOS-PERFIL':'Perfil de Google'};
const rawCampaign = new URLSearchParams(location.search).get('campaign');
const activeCampaign = Object.hasOwn(campaignCodes, rawCampaign) ? rawCampaign : null;
const vehLabel = () => F.marca && F.modelo ? `${F.marca} ${F.modelo}${F.anio ? ' ' + F.anio : ''}` : null;

// ---------- Botones reutilizables ----------
const addBtn = (p, qty = 1, cls = 'btn btn-primary', label = 'Agregar al carrito') => el('button', {class: cls, type:'button', onclick: (e) => { e.stopPropagation(); addToCart(p.sku, typeof qty === 'function' ? qty() : qty); }}, label);
const askBtn = (p, cls = 'btn btn-ghost', label = 'Preguntar a un asesor') => el('button', {class: cls, type:'button', onclick: (e) => { e.stopPropagation(); advisorChat(`${p.name} (${p.sku}) para ${vehLabel() || 'mi vehículo'}`); }}, label);
const fitNote = (p) => { const veh = vehLabel(), fit = veh ? fitsVehicle(p, F.marca, F.modelo, Number(F.anio) || null) : null; return fit === 'confirmar' || p.fits === 'confirmar' ? 'Depende de la polaridad y el borne: un asesor lo confirma antes del despacho.' : `Sirve para: ${p.compat}`; };
function stepper(val, onChange, label) {
  const input = el('input', {type:'number', min:'1', value:String(val), 'aria-label': label || 'Cantidad', class:'qty-in', oninput: () => onChange && onChange(Math.max(1, Number(input.value) || 1))});
  const set = (d) => { input.value = String(Math.max(1, (Number(input.value) || 1) + d)); onChange && onChange(Number(input.value)); };
  const w = el('div', {class:'stepper'}, el('button', {type:'button', 'aria-label':'Restar uno', onclick: () => set(-1)}, '−'), input, el('button', {type:'button', 'aria-label':'Sumar uno', onclick: () => set(1)}, '+'));
  w.value = () => Math.max(1, Number(input.value) || 1); return w;
}

// ---------- Carrito ----------
function addToCart(sku, qty = 1) {
  const p = bySku(sku); if (!p) return;
  const l = state.cart.find((x) => x.sku === sku);
  if (l) l.qty += qty; else state.cart.push({sku, qty});
  toast(`${qty} × ${p.name} agregado${qty > 1 ? 's' : ''} al carrito`);
  const b = $$('.js-cart'); b.forEach((n) => { n.classList.remove('bump'); void n.offsetWidth; n.classList.add('bump'); });
  commit();
}
function setQty(sku, qty) { const l = state.cart.find((x) => x.sku === sku); if (!l) return; l.qty = Math.max(0, qty); state.cart = state.cart.filter((x) => x.qty > 0); commit(); }
function cartLines() {
  if (!state.cart.length) return [el('div', {class:'empty-cart'}, el('p', {}, 'Su carrito está vacío.'), el('a', {class:'link', href:'#catalogo', onclick: closeDrawer}, 'Explorar el catálogo'))];
  return state.cart.map((l) => {
    const p = bySku(l.sku), u = unitPrice(p, l.qty), over = l.qty > avail(p.sku);
    return el('div', {class:'line'}, photo(p.sku, true),
      el('div', {class:'line-main'}, el('div', {class:'line-name'}, p.name), el('div', {class:'line-meta'}, `${p.sku} · ${cop(u)} c/u${u < p.price ? ' (precio taller)' : ''}`),
        over ? el('div', {class:'line-warn'}, `Solo hay ${avail(p.sku)} disponibles; el resto llega en ${p.repo} días`) : null,
        el('div', {class:'q'}, el('button', {type:'button', 'aria-label':`Quitar una unidad de ${p.name}`, onclick: () => setQty(p.sku, l.qty - 1)}, '−'), el('span', {class:'num'}, String(l.qty)), el('button', {type:'button', 'aria-label':`Agregar una unidad de ${p.name}`, onclick: () => setQty(p.sku, l.qty + 1)}, '+'))),
      el('b', {class:'num line-total'}, cop(u * l.qty)));
  });
}
function summary() {
  const t = totals();
  return el('div', {class:'summary'},
    el('div', {class:'kv'}, el('span', {}, 'Subtotal'), el('span', {class:'num'}, cop(t.sub))),
    t.save ? el('div', {class:'kv save'}, el('span', {}, `Precio taller (${VOL_QTY}+ unidades)`), el('span', {class:'num'}, '−' + cop(t.save))) : null,
    el('div', {class:'kv'}, el('span', {}, isTaller() ? 'Entrega en ruta' : 'Domicilio'), el('span', {class:'num'}, t.ship ? cop(t.ship) : 'Sin costo')),
    el('div', {class:'kv total'}, el('span', {}, 'Total'), el('span', {class:'num'}, cop(t.total))),
    el('div', {class:'fine'}, `IVA incluido · sale en la ${route()}`));
}
function renderCartAll() {
  const n = state.cart.reduce((s, l) => s + l.qty, 0);
  $$('.cart-count').forEach((c) => { c.textContent = String(n); c.dataset.n = n; });
  $('#drawer-body').replaceChildren(...cartLines());
  $('#drawer-foot').replaceChildren(...(state.cart.length ? [summary(), el('button', {class:'btn btn-primary btn-block', onclick: () => { closeDrawer(); checkout(); }}, state.user ? 'Confirmar y pagar' : 'Ingresar y pagar'),
    el('button', {class:'btn btn-ghost btn-block', onclick: () => { closeDrawer(); requestQuote(state.cart.map((l) => `${l.qty} × ${l.sku}`).join(', ')); }}, 'Prefiero pedir cotización')] : []));
}

// ---------- Cuenta (sesión real del backend: roles cliente_taller y cliente_particular) ----------
// Customer user for the portal, built from /auth/me. Null for staff roles.
function clientFromMe(me) {
  const type = CLIENT_ROLES[me.rol];
  return type ? {type, id: me.usuario_id, name: me.nombre, contact: me.nombre.split(' ')[0], email: me.email, client: null, credit: false} : null;
}
// The only customer view the logged-in customer may open.
const ownView = () => state.user ? CLIENT_VIEW[state.user.type] : null;
function loginModal(then, mode = 'login') {
  state.pending = then || state.pending;
  const seg = el('div', {class:'seg', role:'group', 'aria-label':'Ingresar o crear cuenta'},
    el('button', {type:'button', 'aria-pressed': String(mode === 'login'), onclick: () => loginModal(null, 'login')}, 'Ingresar'),
    el('button', {type:'button', 'aria-pressed': String(mode === 'signup'), onclick: () => loginModal(null, 'signup')}, 'Crear cuenta'));
  if (mode === 'login') {
    const email = el('input', {id:'li-email', type:'email', required:true, autocomplete:'username', placeholder:'correo@ejemplo.com'}), pass = el('input', {id:'li-pass', type:'password', required:true, autocomplete:'current-password', placeholder:'Contraseña'});
    const err = el('div'), btn = el('button', {class:'btn btn-primary btn-block', type:'submit'}, 'Continuar');
    const form = el('form', {class:'form', onsubmit: async (e) => { e.preventDefault();
      const fail = (msg) => err.replaceChildren(el('div', {class:'alert alert-bad'}, msg));
      btn.disabled = true;
      try {
        const me = await CarsystemSession.login(email.value.trim(), pass.value), u = clientFromMe(me);
        // Customers stay in the portal; staff roles go to their internal panel.
        if (u) signIn(u); else location.href = 'carsystem-admin.html';
      } catch (ex) { fail(ex.status === 401 ? 'Correo o contraseña incorrectos.' : 'No se pudo conectar con el servidor. Intente de nuevo.'); }
      finally { btn.disabled = false; } }},
      el('label', {class:'f', for:'li-email'}, 'Correo', email), el('label', {class:'f', for:'li-pass'}, 'Contraseña', pass), err, btn);
    openModal('Ingrese a su cuenta', [seg, form,
      el('p', {class:'small muted'}, 'Talleres y particulares ingresan con la cuenta que les asignó Carsystem. El personal interno pasa a su panel.')]);
    setTimeout(() => email.focus(), 0);
  } else {
    // The backend has no self-registration yet: accounts are created by Carsystem.
    openModal('Cree su cuenta', [seg,
      el('p', {}, 'Por ahora las cuentas de taller y de particular las crea un asesor de Carsystem.'),
      el('ul', {class:'ticks'}, el('li', {}, 'Talleres: precio por volumen, pedido por referencia y seguimiento.'), el('li', {}, 'Particulares: repuestos para su vehículo, pedidos y seguimiento.')),
      el('p', {class:'small muted'}, 'El catálogo es abierto: puede consultarlo sin cuenta.'),
      el('div', {class:'row-btns'},
        el('button', {class:'btn btn-primary', type:'button', onclick: () => { closeModal(); advisorChat('Solicitud de cuenta'); }}, 'Pedir una cuenta a un asesor'),
        el('a', {class:'btn btn-line', href:'#catalogo', onclick: closeModal}, 'Ver el catálogo'))]);
  }
}
function signIn(u) {
  state.user = u; staffUser = null; closeModal();
  toast(`Hola, ${u.contact}. Sesión iniciada.`, 'ok');
  if (u.vehicle) { const [b, m, y] = u.vehicle; Object.assign(F, {marca:b, modelo:m, anio:String(y)}); syncFinder(); }
  const next = state.pending; state.pending = null;
  commit();
  // Without a pending action, a customer lands on their own view.
  if (next) next(); else location.hash = '#' + ownView();
  App.route();
}
function signOut() {
  CarsystemSession.logout(); state.user = null; state.pending = null; commit();
  // Leaving a customer view: go home instead of asking to log in again.
  if (['#talleres', '#particulares'].includes(location.hash.split('?')[0])) history.replaceState(null, '', '#inicio');
  App.route(); toast('Cerró sesión.');
}
function renderUser() {
  $$('.js-login').forEach((b) => {
    const lbl = b.querySelector('.lbl') || b;
    lbl.textContent = state.user ? state.user.contact : staffUser ? 'Panel interno' : 'Ingresar';
    b.title = state.user ? 'Cerrar sesión' : staffUser ? `${staffUser.nombre} · ${staffUser.rol}` : 'Ingresar';
    b.dataset.on = state.user ? '1' : '';
  });
  $$('.user-type').forEach((n) => { n.textContent = state.user ? (state.user.type === 'taller' ? 'Taller · precios activos' : 'Particular') : ''; });
  // Customer views in the menu: a customer sees only their own; visitors see both (they lead to the login).
  $$('[data-nav="talleres"], [data-nav="particulares"]').forEach((a) => { a.hidden = !!staffUser || (!!state.user && a.dataset.nav !== ownView()); });
}
// Route guard: the catalog and public pages are open; customer views need the matching role.
function guardView(v) {
  if (v !== 'talleres' && v !== 'particulares') return v;
  if (state.user) {
    if (v === ownView()) return v;
    toast(v === 'talleres' ? 'La vista de talleres es solo para cuentas de taller.' : 'La vista de particulares es solo para cuentas de particular.');
    return ownView();
  }
  // Visitors: ask for a customer login, then open the requested view. Staff use their panel.
  if (staffUser) toast('Esta vista es para clientes. Use el panel interno.');
  else setTimeout(() => loginModal(() => { location.hash = '#' + v; }), 0);
  return 'catalogo';
}
// Restores the session kept by session.js (sessionStorage) when the page loads.
async function restoreSession() {
  let me = null;
  try { me = await CarsystemSession.me(); } catch (e) { console.warn('No se pudo validar la sesión.', e); }
  state.user = me ? clientFromMe(me) : null;
  staffUser = me && !state.user ? me : null;
}

// ---------- Pago simulado ----------
function checkout() {
  if (!state.cart.length) { toast('Agregue productos al carrito primero.'); return; }
  if (!state.user) { loginModal(checkout); return; }
  const t = totals(), u = state.user, credit = u.type === 'taller' && u.credit, avl = credit ? u.limit - creditUsed(u) : 0;
  const methods = [
    credit ? ['credito', 'Crédito 30 días', `Cupo disponible ${cop(avl)}`, t.total <= avl] : null,
    ['pse', 'PSE · débito desde su banco', 'Paga en la página de su banco', true],
    ['tarjeta', 'Tarjeta débito o crédito', 'En la pasarela certificada; no guardamos su tarjeta', true],
    ['billetera', 'Billetera digital', 'Pago desde la app de su billetera en el celular', true],
  ].filter(Boolean);
  let chosen = methods.find((m) => m[3])[0];
  const payLabel = () => chosen === 'credito' ? 'Confirmar pedido a crédito' : `Pagar ${cop(t.total)}`;
  const payBtn = el('button', {class:'btn btn-primary btn-block', onclick: () => gateway(chosen, t)}, payLabel());
  const list = el('div', {class:'pay', role:'radiogroup', 'aria-label':'Método de pago'}, ...methods.map(([id, label, sub, ok]) => {
    const r = el('input', {type:'radio', name:'pm', value:id, id:'pm-' + id, checked: id === chosen, disabled: !ok, onchange: () => { chosen = id; payBtn.textContent = payLabel(); }});
    return el('label', {for:'pm-' + id}, r, el('span', {}, el('b', {}, label), el('small', {}, ok ? sub : 'El total supera su cupo disponible')));
  }));
  openModal('Confirmar y pagar', [steps(2),
    el('div', {class:'review'}, ...state.cart.map((l) => { const p = bySku(l.sku); return el('div', {class:'kv'}, el('span', {}, `${l.qty} × ${p.name}`), el('b', {class:'num'}, cop(unitPrice(p, l.qty) * l.qty))); })),
    summary(), el('div', {class:'muted small'}, `Factura electrónica a ${u.email}.`), list, payBtn]);
}
const steps = (n) => el('ol', {class:'steps'}, ...['Revisión', 'Pago', 'Confirmación'].map((s, i) => el('li', {class: i < n ? 'on' : ''}, el('b', {}, String(i + 1)), s)));
function gateway(method, t) {
  const label = {credito:'Crédito 30 días', pse:'PSE', tarjeta:'Tarjeta', billetera:'Billetera digital'}[method];
  openModal('Procesando pago', [steps(2),
    el('div', {class:'gateway'}, el('div', {class:'spinner', 'aria-hidden':'true'}), el('b', {}, method === 'credito' ? 'Validando cupo de crédito…' : `Conectando con la pasarela de pago (${label})…`), el('span', {class:'small muted'}, 'Simulación: no se cobra nada ni se piden datos de pago.'))]);
  setTimeout(() => confirmOrder(method, label, t), 1400);
}
function confirmOrder(method, label, t) {
  const u = state.user, id = 'W-' + String(1001 + state.orders.filter((o) => o.channel === 'Web').length);
  const order = {id, client: u.client, user: u.email, date:'9 nov 2026', lines: state.cart.map((l) => ({...l})), total: t.total, status:0, pay: label, channel:'Web', route: route()};
  state.orders.unshift(order);
  const short = order.lines.filter((l) => moveUnits(l.sku, l.qty, 'Vendido', id, 'Pedido web pagado') < l.qty);
  if (short.length) order.backorder = short.map((l) => l.sku);
  if (method === 'credito') state.credit[u.email] = creditUsed(u) + t.total;
  state.items.unshift({id:'S-' + (300 + state.items.length), ch:'Web', client: u.client, who: u.name, origin:'Pedido web', cmp: activeCampaign || 'WEB', motive:'Pedido pagado', arrived: nowMin, order: id, sku: order.lines[0].sku, qty: order.lines[0].qty,
    msgs:[{from:'cliente', t:`Pedido ${id}: ${order.lines.map((l) => `${l.qty} × ${bySku(l.sku).name}`).join(', ')}. Total ${cop(t.total)} · ${label}.`}], status:'Pedido', respondedAt:null, quote:{value:t.total}, result:null, loss:null});
  state.cart = [];
  openModal('Pedido confirmado', [steps(3),
    el('div', {class:'alert alert-ok'}, `Pedido ${id} ${method === 'credito' ? 'cargado a su crédito' : 'pagado'} por ${cop(t.total)}.`),
    el('p', {}, `Sale en la ${order.route}. Le avisamos por WhatsApp cuando esté en alistamiento, en ruta y entregado.`), tracker(order),
    el('p', {class:'small muted'}, `Factura electrónica enviada a ${u.email} (simulado).`),
    el('div', {class:'row-btns'}, el('a', {class:'btn btn-primary', href:'#pedidos', onclick: closeModal}, 'Seguir mi pedido'), el('button', {class:'btn btn-ghost', onclick: closeModal}, 'Seguir comprando'))]);
  commit();
}

// ---------- Solicitud de cotización (también desde enlaces de campaña) ----------
function requestQuote(prefill) {
  const u = state.user;
  const name = el('input', {placeholder:'Ej. Cliente demo', required:true, maxlength:80, value: u ? u.name : ''});
  const segment = el('select', {}, el('option', {selected: !isTaller()}, 'Particular'), el('option', {selected: isTaller()}, 'Taller'));
  const vehicle = el('input', {placeholder:'Marca, modelo y año', required:true, maxlength:100, value: vehLabel() || (u && u.vehicle ? u.vehicle.join(' ') : '')});
  const product = el('input', {placeholder:'Repuesto o referencia', required:true, maxlength:120, value: typeof prefill === 'string' ? prefill : ''});
  const qty = el('input', {type:'number', min:1, max:1000, value:1, required:true});
  const check = el('input', {type:'checkbox', required:true});
  const form = el('form', {class:'form', onsubmit: (e) => { e.preventDefault();
    const item = {id:'S-' + (900 + state.items.length), ch:'Chat web', client: u && u.client ? u.client : null, who: name.value.trim(), origin: activeCampaign ? campaignCodes[activeCampaign] : 'Sitio web', cmp: activeCampaign || 'WEB', motive:'Solicitud de cotización', arrived: nowMin,
      sku: (PRODUCTS.find((p) => product.value.toUpperCase().includes(p.sku)) || {}).sku || null, qty: Number(qty.value), veh: vehicle.value.trim(), msgs:[{from:'cliente', t: segment.value + ' · ' + product.value.trim()}], status:'Nueva', respondedAt:null, quote:null, result:null, loss:null, autoAck: !isOpen()};
    state.items.unshift(item); commit();
    openModal('Solicitud recibida', [el('div', {class:'alert alert-ok'}, `Solicitud ${item.id} registrada.`),
      el('p', {}, isOpen() ? 'Le confirmamos disponibilidad y precio en máximo 60 minutos en horario de atención.' : 'Recibimos su solicitud. Le respondemos desde las 8:00 a. m. del siguiente día hábil.'),
      el('p', {class:'small muted'}, 'Demo: la solicitud aparece en la bandeja del portal administrativo con su origen.'), el('button', {class:'btn btn-ghost', onclick: closeModal}, 'Cerrar')]);
  }},
    el('p', {class:'alert alert-steel'}, 'Use datos ficticios. Esta solicitud no se envía a un servidor.'),
    activeCampaign ? el('p', {class:'small muted'}, 'Campaña: ' + activeCampaign) : null,
    el('div', {class:'form-2'}, el('label', {class:'f'}, 'Nombre de prueba', name), el('label', {class:'f'}, 'Tipo de cliente', segment)),
    el('label', {class:'f'}, 'Vehículo', vehicle), el('div', {class:'form-2'}, el('label', {class:'f'}, 'Repuesto', product), el('label', {class:'f'}, 'Cantidad', qty)),
    el('label', {class:'check'}, check, el('span', {}, 'Entiendo que esta es una simulación sin datos reales.')), el('button', {class:'btn btn-primary btn-block', type:'submit'}, 'Enviar solicitud'));
  openModal('Pedir cotización', [el('p', {class:'muted'}, 'Respondemos en máximo 60 minutos en horario de atención.'), form]);
}

// ---------- Catálogo y compatibilidad ----------
function filteredProducts() {
  const anio = Number(F.anio) || null, q = F.q.trim().toLowerCase();
  let list = PRODUCTS.filter((p) => (!F.cat || p.cat === F.cat) && (!F.marca || !F.modelo || fitsVehicle(p, F.marca, F.modelo, anio)) && (!F.brands.size || F.brands.has(p.brand)) && (!F.stock || avail(p.sku) > 0)
    && (!q || `${p.sku} ${p.name} ${p.brand} ${p.cat} ${p.compat}`.toLowerCase().includes(q)));
  if (F.sort === 'price-asc') list = list.slice().sort((a, b) => a.price - b.price);
  if (F.sort === 'price-desc') list = list.slice().sort((a, b) => b.price - a.price);
  if (F.sort === 'stock') list = list.slice().sort((a, b) => avail(b.sku) - avail(a.sku));
  return list;
}
function fillModels(selBrand, selModel) {
  const fm = $(selBrand), fo = $(selModel); if (!fm || !fo) return;
  fo.replaceChildren(el('option', {value:''}, fm.value ? 'Todos los modelos' : 'Modelo'), ...(VEHICLES[fm.value] || []).map((m) => el('option', {}, m))); fo.disabled = !fm.value;
}
function setupFinder(prefix) {
  const fm = $(`#${prefix}-marca`), fo = $(`#${prefix}-modelo`), fa = $(`#${prefix}-anio`), fc = $(`#${prefix}-cat`);
  if (!fm) return;
  fm.replaceChildren(el('option', {value:''}, 'Marca'), ...Object.keys(VEHICLES).map((b) => el('option', {}, b)));
  if (fa) fa.replaceChildren(el('option', {value:''}, 'Año'), ...Array.from({length: 17}, (_, i) => el('option', {}, String(2023 - i))));
  if (fc) fc.replaceChildren(el('option', {value:''}, 'Todos los sistemas'), ...CATS.map((c) => el('option', {}, c.name)));
  fillModels(`#${prefix}-marca`, `#${prefix}-modelo`);
  fm.addEventListener('change', () => fillModels(`#${prefix}-marca`, `#${prefix}-modelo`));
}
function syncFinder() {
  ['f', 'hs'].forEach((pre) => { const fm = $(`#${pre}-marca`); if (!fm) return; fm.value = F.marca; fillModels(`#${pre}-marca`, `#${pre}-modelo`); $(`#${pre}-modelo`).value = F.modelo; if ($(`#${pre}-anio`)) $(`#${pre}-anio`).value = F.anio; if ($(`#${pre}-cat`)) $(`#${pre}-cat`).value = F.cat; });
  if ($('#f-q')) $('#f-q').value = F.q;
}
function bindCatalogFilters() {
  setupFinder('f'); setupFinder('hs');
  const read = () => { F.marca = $('#f-marca')?.value || ''; F.modelo = $('#f-modelo')?.value || ''; F.anio = $('#f-anio')?.value || ''; if ($('#f-cat')) F.cat = $('#f-cat').value; renderCatalog(); };
  ['#f-marca', '#f-modelo', '#f-anio', '#f-cat'].forEach((s) => $(s) && $(s).addEventListener('change', read));
  $('#f-q') && $('#f-q').addEventListener('input', (e) => { F.q = e.target.value; renderCatalog(); });
  $('#f-sort') && $('#f-sort').addEventListener('change', (e) => { F.sort = e.target.value; renderCatalog(); });
  $('#f-stock') && $('#f-stock').addEventListener('change', (e) => { F.stock = e.target.checked; renderCatalog(); });
  $('#home-search') && $('#home-search').addEventListener('submit', (e) => { e.preventDefault(); F.marca = $('#hs-marca').value; F.modelo = $('#hs-modelo').value; F.anio = $('#hs-anio') ? $('#hs-anio').value : ''; F.cat = $('#hs-cat') ? $('#hs-cat').value : ''; syncFinder(); renderCatalog(); location.hash = '#catalogo'; });
  $$('.js-search').forEach((f) => f.addEventListener('submit', (e) => { e.preventDefault(); F.q = f.querySelector('input').value; syncFinder(); renderCatalog(); location.hash = '#catalogo'; }));
}
function goCat(cat) { F.cat = cat; syncFinder(); renderCatalog(); location.hash = '#catalogo'; }
function clearFilters() { Object.assign(F, {marca:'', modelo:'', anio:'', cat:'', q:'', stock:false}); F.brands.clear(); if ($('#f-stock')) $('#f-stock').checked = false; syncFinder(); renderCatalog(); }
function renderCatalog() {
  const box = $('#catalog-grid'); if (!box) return;
  const list = filteredProducts(), veh = vehLabel();
  if ($('#catalog-title')) $('#catalog-title').textContent = veh ? `Repuestos para su ${veh}` : F.cat ? F.cat : 'Todos los repuestos';
  if ($('#catalog-count')) $('#catalog-count').textContent = `${list.length} de ${PRODUCTS.length} referencias`;
  // Sistemas como lista o botones
  const cb = $('#f-cats');
  if (cb) cb.replaceChildren(...[{name:''}, ...CATS].map((c) => { const n = c.name ? PRODUCTS.filter((p) => p.cat === c.name).length : PRODUCTS.length; return el('button', {type:'button', class:'cat-opt', 'aria-pressed': String(F.cat === c.name), onclick: () => { F.cat = c.name; syncFinder(); renderCatalog(); }}, el('span', {}, c.name || 'Todos'), el('small', {class:'num'}, String(n))); }));
  const bb = $('#f-brands');
  if (bb) bb.replaceChildren(...[...new Set(PRODUCTS.map((p) => p.brand))].map((b) => el('label', {class:'check'}, el('input', {type:'checkbox', checked: F.brands.has(b), onchange: (e) => { e.target.checked ? F.brands.add(b) : F.brands.delete(b); renderCatalog(); }}), el('span', {}, b), el('small', {class:'num muted'}, String(PRODUCTS.filter((p) => p.brand === b).length)))));
  const act = $('#f-active');
  if (act) { const chips = []; if (veh) chips.push(['Vehículo: ' + veh, () => { F.marca = F.modelo = F.anio = ''; }]); if (F.cat) chips.push(['Sistema: ' + F.cat, () => { F.cat = ''; }]); if (F.q) chips.push([`“${F.q}”`, () => { F.q = ''; }]); F.brands.forEach((b) => chips.push(['Marca: ' + b, () => F.brands.delete(b)])); if (F.stock) chips.push(['Solo disponibles', () => { F.stock = false; if ($('#f-stock')) $('#f-stock').checked = false; }]);
    act.replaceChildren(...chips.map(([t, fn]) => el('button', {type:'button', class:'fchip', onclick: () => { fn(); syncFinder(); renderCatalog(); }}, t, el('span', {'aria-hidden':'true'}, ' ×'))), chips.length > 1 ? el('button', {type:'button', class:'link small', onclick: clearFilters}, 'Limpiar todo') : null); }
  if (!list.length) { box.replaceChildren(el('div', {class:'empty'}, el('p', {}, veh ? `Aún no tenemos referencias en línea para ${veh} con esos filtros.` : 'No encontramos repuestos con esos filtros.'), el('div', {class:'row-btns'}, el('button', {class:'btn btn-primary', onclick: () => advisorChat(`Busca repuesto para ${veh || 'su vehículo'}`)}, 'Pedir ayuda a un asesor'), el('button', {class:'btn btn-ghost', onclick: clearFilters}, 'Quitar filtros')))); if (SKIN.afterCatalog) SKIN.afterCatalog(); return; }
  box.replaceChildren(...list.map((p) => SKIN.productCard(p)));
  if (SKIN.afterCatalog) SKIN.afterCatalog();
}
function productDetail(sku) {
  const p = bySku(sku), [txt, tone] = stockState(p); let q = 1;
  const priceBox = el('div', {class:'pd-price'});
  const drawPrice = () => { const u = unitPrice(p, q); priceBox.replaceChildren(el('span', {class:'num big'}, cop(u * q)), el('span', {class:'muted small'}, q > 1 ? `${q} × ${cop(u)}` : 'Precio unitario · IVA incluido'), isTaller() && q < VOL_QTY ? el('span', {class:'small hint'}, `Desde ${VOL_QTY} unidades: ${cop(unitPrice(p, VOL_QTY, true))} c/u`) : null, !isTaller() ? el('span', {class:'small hint'}, `Talleres: 5 % menos desde ${VOL_QTY} unidades`) : null); };
  const st = stepper(1, (v) => { q = v; drawPrice(); }, `Cantidad de ${p.name}`); drawPrice();
  const fits = p.fits === 'confirmar' ? [el('li', {}, 'Varios modelos: polaridad y borne se confirman con un asesor')] : p.fits.map(([b, m, a, z]) => el('li', {class: F.marca === b && F.modelo === m ? 'hit' : ''}, `${b} ${m}`, el('span', {class:'num muted'}, `${a}–${z}`)));
  openModal(p.name, [el('div', {class:'pd'},
    el('div', {class:'pd-media'}, photo(p.sku), el('div', {class:'pd-thumbs'}, photo(p.sku, true), photo(p.sku, true), photo(p.sku, true))),
    el('div', {class:'pd-info'},
      el('div', {class:'pd-top'}, el('span', {class:'mono muted'}, `Ref. ${p.sku} · ${p.brand}`), chip(txt, tone)),
      el('p', {class:'pd-spec'}, p.spec), priceBox,
      el('div', {class:'pd-buy'}, st, el('button', {class:'btn btn-primary', onclick: () => { addToCart(p.sku, st.value()); closeModal(); }}, 'Agregar al carrito')),
      el('button', {class:'btn btn-ghost btn-block', onclick: () => { closeModal(); requestQuote(`${p.name} · ${p.sku}`); }}, 'Pedir cotización de esta referencia'),
      el('dl', {class:'pd-dl'}, el('dt', {}, 'Garantía'), el('dd', {}, `${p.warranty} meses · condiciones por validar`), el('dt', {}, 'Entrega'), el('dd', {}, `${route()[0].toUpperCase() + route().slice(1)}`), el('dt', {}, 'Reposición'), el('dd', {}, `${p.repo} días si se agota`)),
      el('div', {class:'pd-fit'}, el('b', {}, 'Compatibilidad'), el('ul', {}, ...fits)),
      el('p', {class:'small muted'}, '¿No está seguro? Envíenos la placa o el modelo y año.'), el('div', {class:'row-btns'}, askBtn(p, 'btn btn-sm', 'Confirmar con un asesor'), el('button', {class:'btn btn-sm', onclick: () => openWhatsApp(`Consulta por ${p.name} (${p.sku})`)}, 'WhatsApp'))))], true);
}

// ---------- Talleres (B2B) ----------
function renderTaller() {
  const u = state.user, taller = isTaller();
  if ($('#t-welcome')) $('#t-welcome').replaceChildren(...(taller
    ? [el('div', {}, el('span', {class:'eyebrow'}, 'Portal de talleres'), el('h1', {}, `Hola, ${u.name}`), el('p', {class:'muted'}, `${u.credit ? 'Crédito 30 días activo' : 'Pago de contado'} · Entrega en la ${route()}`)), chip('Precios de taller activos', 'ok')]
    : [el('div', {}, el('span', {class:'eyebrow'}, 'Portal de talleres'), el('h1', {}, 'Compre por referencia, sin esperar cotización'), el('p', {class:'muted'}, 'Ingrese para ver precios de taller, usar su crédito y seguir sus pedidos.')), el('div', {class:'row-btns'}, el('button', {class:'btn btn-primary', onclick: () => loginModal()}, 'Ingresar'), el('button', {class:'btn btn-ghost', onclick: () => loginModal(null, 'signup')}, 'Solicitar cuenta de taller'))]));
  if ($('#t-cats')) $('#t-cats').replaceChildren(...['Todos', ...CATS.map((c) => c.name)].map((c) => el('button', {type:'button', class:'pill', 'aria-pressed': String((state.tCat || 'Todos') === c), onclick: () => { state.tCat = c; renderTaller(); }}, c)));
  const tq = (state.tq || '').toLowerCase();
  const rows = PRODUCTS.filter((p) => (!state.tCat || state.tCat === 'Todos' || p.cat === state.tCat) && (!tq || `${p.sku} ${p.name} ${p.compat}`.toLowerCase().includes(tq)));
  if ($('#t-table')) $('#t-table').replaceChildren(
    el('thead', {}, el('tr', {}, el('th', {}, 'Producto'), el('th', {}, 'Existencias'), el('th', {class:'n'}, 'Lista'), el('th', {class:'n'}, `Taller ${VOL_QTY}+`), el('th', {class:'n'}, 'Cant.'), el('th', {}, el('span', {class:'sr'}, 'Acción')))),
    el('tbody', {}, ...rows.map((p) => {
      const [txt, tone] = stockState(p), qty = el('input', {class:'qty-in', type:'number', min:'1', value: String(VOL_QTY), 'aria-label':`Cantidad de ${p.name}`});
      return el('tr', {},
        el('td', {}, el('button', {class:'prodcell', type:'button', onclick: () => productDetail(p.sku)}, photo(p.sku, true), el('span', {}, el('b', {}, p.name), el('span', {class:'mono muted'}, `${p.sku} · ${p.brand}`), el('span', {class:'compat-line'}, p.compat)))),
        el('td', {}, chip(txt, tone)),
        el('td', {class:'n num'}, cop(p.price)),
        el('td', {class:'n num ' + (taller ? 'strong' : 'muted')}, taller ? cop(unitPrice(p, VOL_QTY, true)) : 'Ingrese'),
        el('td', {class:'n'}, qty),
        el('td', {class:'n'}, el('button', {class:'btn btn-sm btn-line', onclick: () => addToCart(p.sku, Math.max(1, Number(qty.value) || 1))}, 'Agregar')));
    })));
  if ($('#t-cart')) $('#t-cart').replaceChildren(el('h3', {}, 'Su pedido'), ...cartLines(), state.cart.length ? el('div', {class:'t-cart-foot'}, summary(), el('button', {class:'btn btn-primary btn-block', onclick: checkout}, taller ? 'Confirmar y pagar' : 'Ingresar y pagar')) : null);
  if ($('#t-account')) {
    if (taller) {
      const used = creditUsed(u), lim = u.limit || 0;
      $('#t-account').replaceChildren(el('h3', {}, 'Su cuenta'),
        u.credit ? el('div', {class:'credit'}, el('div', {class:'kv'}, el('span', {}, 'Cupo disponible'), el('b', {class:'num'}, cop(lim - used))), el('div', {class:'meter', 'aria-hidden':'true'}, el('i', {style:`width:${Math.min(100, used / lim * 100)}%`})), el('div', {class:'small muted'}, `Usado ${cop(used)} de ${cop(lim)} (cupo de ejemplo)`)) : el('p', {class:'small muted'}, 'Pago de contado. Pida estudio de crédito a su asesor.'),
        el('div', {class:'small'}, 'Su asesor: ', el('b', {}, 'Asesor Demo B'), ' · ruta de los martes y jueves'),
        el('div', {class:'row-btns'}, el('a', {class:'btn btn-sm', href:'#ayuda'}, 'Preguntas frecuentes'), el('button', {class:'btn btn-sm', onclick: () => advisorChat('Portal de talleres')}, 'Hablar con mi asesor')));
    } else $('#t-account').replaceChildren(el('h3', {}, 'Beneficios para talleres'), el('ul', {class:'ticks'}, el('li', {}, 'Pedido por referencia sin esperar cotización'), el('li', {}, `Precio por volumen desde ${VOL_QTY} unidades (propuesta del piloto)`), el('li', {}, 'Crédito para clientes aprobados'), el('li', {}, 'Seguimiento y factura electrónica')));
  }
  if ($('#t-orders')) {
    const mine = myOrders();
    $('#t-orders').replaceChildren(el('h3', {}, 'Mis pedidos'), ...(taller ? (mine.length ? mine.slice(0, 5).map(orderBlock) : [el('p', {class:'small muted'}, 'Aún no tiene pedidos.')]) : [el('p', {class:'small muted'}, 'Ingrese para ver sus pedidos y repetir compras anteriores.')]));
  }
}
const myOrders = () => state.user ? state.orders.filter((o) => (state.user.client && o.client === state.user.client) || o.user === state.user.email) : [];
function orderBlock(o) {
  return el('div', {class:'order'},
    el('div', {class:'order-top'}, el('b', {}, `${o.id} · ${o.date}`), el('span', {class:'num'}, cop(o.total))),
    el('div', {class:'small muted'}, o.lines.map((l) => `${l.qty} × ${bySku(l.sku).name}`).join(', ')), tracker(o),
    el('div', {class:'row-btns'}, el('button', {class:'btn btn-sm', onclick: () => { o.lines.forEach((l) => addToCart(l.sku, l.qty)); }}, 'Volver a pedir'),
      o.status < 3 ? el('button', {class:'link small', onclick: () => advanceOrder(o)}, 'Avanzar estado (demo)') : el('span', {class:'small muted'}, 'Factura electrónica enviada')));
}
function bindQuickOrder() {
  if (!$('#qo-form')) return;
  $('#sku-list').replaceChildren(...PRODUCTS.map((p) => el('option', {value:`${p.sku} · ${p.name}`})));
  $('#qo-form').addEventListener('submit', (e) => {
    e.preventDefault();
    const v = $('#qo-sku').value.trim().toLowerCase(), q = Math.max(1, Number($('#qo-qty').value) || 1);
    const p = PRODUCTS.find((x) => v.startsWith(x.sku.toLowerCase())) || PRODUCTS.find((x) => x.name.toLowerCase().includes(v) && v.length > 2);
    if (!p) { toast('No encontramos esa referencia. Revise el código o hable con su asesor.', 'bad'); return; }
    addToCart(p.sku, q); $('#qo-sku').value = '';
  });
  $('#t-q') && $('#t-q').addEventListener('input', (e) => { state.tq = e.target.value; renderTaller(); $('#t-q').focus(); });
}

// ---------- Seguimiento de pedidos ----------
function renderTracking() {
  const box = $('#my-orders'); if (!box) return;
  const mine = myOrders();
  box.replaceChildren(...(state.user ? (mine.length ? mine.map(orderBlock) : [el('p', {class:'muted'}, 'Aún no tiene pedidos en esta cuenta.')]) : [el('div', {class:'empty'}, el('p', {}, 'Ingrese para ver todos sus pedidos, o consulte uno con su número.'), el('button', {class:'btn btn-ghost', onclick: () => loginModal()}, 'Ingresar'))]));
}
function bindTracking() {
  const f = $('#track-form'); if (!f) return;
  f.addEventListener('submit', (e) => { e.preventDefault(); const id = $('#track-id').value.trim().toUpperCase(), o = state.orders.find((x) => x.id === id), r = $('#track-result');
    r.replaceChildren(o ? el('div', {class:'track-card'}, el('div', {class:'order-top'}, el('b', {}, `Pedido ${o.id}`), chip(STAGES[o.status], o.status === 3 ? 'ok' : 'steel')), el('div', {class:'small muted'}, `${o.date} · ${o.lines.map((l) => `${l.qty} × ${bySku(l.sku).name}`).join(', ')}`), tracker(o), el('div', {class:'small muted'}, o.route ? `Entrega: ${o.route}` : `Pago: ${o.pay}`))
      : el('div', {class:'alert alert-warn'}, `No encontramos el pedido ${id || ''}. Revise el número (ej.: V035 o W-1001) o escríbanos.`)); });
}

// ---------- Asistente virtual (respuestas predeterminadas) y asesor ----------
const chat = {data:{}, human:false, context:''};
const say = (cls, t) => { const b = $('#chat-body'); b.append(el('div', {class:'msg ' + cls}, t)); b.scrollTop = 1e6; };
const bot = (t) => say('bot', t), me = (t) => say('me', t), sys = (t) => say('sys', t);
const human = (who, t) => { const b = $('#chat-body'); b.append(el('div', {class:'msg human'}, el('b', {}, `${who} · asesor Carsystem`), t)); b.scrollTop = 1e6; };
const opts = (list) => $('#chat-opts').replaceChildren(...list.map(([label, fn, cls]) => el('button', {class:'opt ' + (cls || ''), type:'button', onclick: () => { me(label); fn(); }}, label)));
function mountAssistant() {
  const panel = el('section', {class:'assistant', id:'assistant', 'aria-labelledby':'chat-title', hidden:true},
    el('header', {class:'as-head'}, el('div', {class:'as-avatar', 'aria-hidden':'true'}, 'C'), el('div', {}, el('h2', {id:'chat-title'}, 'Asistente Carsystem'), el('span', {id:'chat-sub'}, 'Le guía en 4 preguntas'), chip('', '', 'as-status')), el('button', {class:'x', type:'button', 'aria-label':'Cerrar asistente', onclick: toggleAssistant}, '×')),
    el('div', {class:'chat-body', id:'chat-body', 'aria-live':'polite'}), el('div', {class:'chat-opts', id:'chat-opts'}));
  const fab = el('div', {class:'fabs'},
    el('button', {class:'fab fab-wa js-wa', type:'button', 'aria-label':'Escribir por WhatsApp'}, icon('wa', 22)),
    el('button', {class:'fab fab-chat', type:'button', id:'assistant-toggle', 'aria-expanded':'false', 'aria-controls':'assistant'}, icon('chat', 20), el('span', {}, 'Asistente')));
  document.body.append(panel, fab);
  $('#assistant-toggle').addEventListener('click', toggleAssistant);
}
function toggleAssistant(force) { const p = $('#assistant'), open = typeof force === 'boolean' ? force : p.hidden; p.hidden = !open; $('#assistant-toggle').setAttribute('aria-expanded', String(open)); document.body.classList.toggle('as-open', open); }
function chatStatus(text, tone) { const s = $('.as-status'); s.textContent = text; s.className = `chip chip-${tone} as-status`; }
function chatStart() {
  chat.data = {}; chat.human = false; $('#chat-body').replaceChildren();
  $('#chat-title').textContent = 'Asistente Carsystem'; $('#chat-sub').textContent = 'Le guía en 4 preguntas';
  chatStatus(isOpen() ? 'Asesores en línea' : 'Fuera de horario', isOpen() ? 'ok' : 'warn');
  const u = state.user;
  bot(u && u.type === 'particular' ? `¡Hola, ${u.contact}!` : '¡Hola! Soy el asistente de Carsystem.');
  bot(isOpen() ? 'Le ayudo a encontrar la pieza y, si lo prefiere, le paso con una persona en cualquier momento.' : 'Estamos cerrados (abrimos a las 8:00 a. m.), pero dejemos lista su solicitud para que mañana no tenga que repetirla.');
  if (u && u.vehicle) { const [b, m, y] = u.vehicle; chat.data = {marca:b, modelo:m, anio:y}; bot(`¿Es para su ${b} ${m} ${y}?`); opts([['Sí, para ese', askSys], ['Otro vehículo', askBrand], ['Preguntas frecuentes', faqBot], ['Escribir una pregunta', askFree], ['Hablar con un asesor', () => advisorChat('Desde el asistente'), 'opt-alt']]); return; }
  bot('¿Qué necesita?'); opts([['Buscar un repuesto', askBrand], ['Estado de mi pedido', () => { bot('Puede consultarlo con su número de pedido en Seguimiento.'); location.hash = '#pedidos'; opts([['Empezar de nuevo', chatStart]]); }], ['Preguntas frecuentes', faqBot], ['Escribir una pregunta', askFree], ['Hablar con un asesor', () => advisorChat('Desde el asistente'), 'opt-alt']]);
}
function faqBot() { bot('Elija una pregunta:'); opts([...FAQ.slice(0, 6).map((f) => [f.q, () => { bot(f.a.join(' ')); opts([['Otra pregunta', faqBot], ['Ver todas', () => { location.hash = '#ayuda'; }], ['Empezar de nuevo', chatStart]]); }]), ['Volver', chatStart]]); }
function askBrand() { bot('¿De qué marca es su vehículo?'); opts([...Object.keys(VEHICLES).map((b) => [b, () => { chat.data.marca = b; askModel(); }]), ['Hablar con un asesor', () => advisorChat('Desde el asistente'), 'opt-alt']]); }
function askModel() { bot('¿Qué modelo?'); opts(VEHICLES[chat.data.marca].map((m) => [m, () => { chat.data.modelo = m; askYear(); }])); }
function askYear() { bot('¿De qué año?'); opts(['2012', '2015', '2016', '2018', '2019', '2020', '2022'].map((y) => [y, () => { chat.data.anio = Number(y); askSys(); }])); }
function askSys() { bot('¿Qué necesita cambiar o qué nota raro?'); opts([['Frenos (ruido o vibración)', () => { chat.data.cat = 'Frenos'; suggest(); }], ['Motor', () => { chat.data.cat = 'Motor'; suggest(); }], ['Suspensión (golpes)', () => { chat.data.cat = 'Suspensión'; suggest(); }], ['No enciende o batería', () => { chat.data.cat = 'Eléctrico'; suggest(); }], ['Se recalienta', () => { chat.data.cat = 'Refrigeración'; suggest(); }], ['Mantenimiento: filtros', () => { chat.data.cat = 'Filtros'; suggest(); }], ['No sé, prefiero un asesor', () => advisorChat('No sabe qué necesita'), 'opt-alt']]); }
function suggest() {
  const {marca, modelo, anio, cat} = chat.data, veh = `${marca} ${modelo} ${anio}`;
  chat.context = `${veh} · ${cat}`;
  const hits = PRODUCTS.filter((p) => p.cat === cat && fitsVehicle(p, marca, modelo, anio));
  if (!hits.length) { bot(`No tengo en línea una referencia de ${cat.toLowerCase()} para su ${veh}. Un asesor puede buscarla en los catálogos de proveedores.`); opts([['Hablar con un asesor', () => advisorChat(chat.context), 'opt-alt'], ['Empezar de nuevo', chatStart]]); return; }
  hits.forEach((p) => bot(`${p.fits === 'confirmar' ? 'Posible' : 'Compatible'}: ${p.name} (${p.sku}), ${cop(p.price)}. ${stockState(p)[0]}.`));
  Object.assign(F, {marca, modelo, anio:String(anio), cat}); syncFinder(); renderCatalog();
  bot('Le dejé esas referencias en el catálogo, con foto y precio. ¿Qué desea hacer?');
  opts([...hits.slice(0, 2).map((p) => [`Agregar ${p.sku} al carrito`, () => { addToCart(p.sku, 1); bot(`Listo. El domicilio es de ${cop(SHIP_PART)} y llega en la ${route()}.`); }]), ['Ver en el catálogo', () => { location.hash = '#catalogo'; }], ['Confirmar con un asesor', () => advisorChat(chat.context), 'opt-alt'], ['Empezar de nuevo', chatStart]]);
}
function advisorChat(context) {
  toggleAssistant(true);
  const ctx = context || chat.context || 'Consulta general', u = state.user;
  chat.human = true;
  $('#chat-title').textContent = 'Chat con un asesor'; $('#chat-sub').textContent = 'Una persona del equipo Carsystem';
  const item = {id:'S-' + (400 + state.items.length), ch:'Chat web', client: u && u.client ? u.client : null, who: u ? u.name : null, origin:'Sitio web', cmp: activeCampaign || 'WEB', motive:'Chat con asesor', arrived: nowMin, sku: null, qty:1, veh: chat.data.marca ? `${chat.data.marca} ${chat.data.modelo} ${chat.data.anio}` : (u && u.vehicle ? u.vehicle.join(' ') : null),
    msgs:[{from:'cliente', t:`Pide hablar con un asesor. Contexto del asistente: ${ctx}.`}], status:'Nueva', respondedAt:null, quote:null, result:null, loss:null, autoAck: !isOpen()};
  state.items.unshift(item); save();
  sys('Le estamos conectando con un asesor. Le pasamos lo que ya le contó al asistente.');
  if (!isOpen()) {
    chatStatus('Fuera de horario', 'warn');
    bot('Ahora no hay asesores conectados. ¿Quiere que le llamen mañana?');
    opts([['8:00 a 10:00 a. m.', () => callback('8:00 a 10:00 a. m.')], ['10:00 a. m. a 12:00 m.', () => callback('10:00 a. m. a 12:00 m.')], ['Prefiero WhatsApp', () => bot('Escríbanos al WhatsApp de Carsystem; su caso ya quedó registrado y le responden desde las 8:00 a. m.')]]);
    return;
  }
  const who = ADVISORS[0];
  chatStatus(`${who} en línea`, 'ok');
  $('#chat-opts').replaceChildren();
  setTimeout(() => {
    sys(`${who} se unió a la conversación`);
    human(who, `Hola${u ? ', ' + u.contact : ''}, soy ${who}. Veo que nos escribe por: ${ctx}. Ya reviso disponibilidad en bodega para confirmarle.`);
    item.respondedAt = nowMin + 1; item.status = 'Cotizada'; item.msgs.push({from:'asesor', t:`${who}: saludo y revisión de disponibilidad.`}); save();
    const input = el('input', {class:'inp', id:'chat-in', placeholder:'Escriba su mensaje', autocomplete:'off', 'aria-label':'Mensaje para el asesor'});
    let turn = 0;
    $('#chat-opts').replaceChildren(el('form', {class:'chat-form', onsubmit: (e) => { e.preventDefault(); const v = input.value.trim(); if (!v) return; me(v); input.value = ''; item.msgs.push({from:'cliente', t:v}); save();
      const replies = [`Confirmado: está disponible en bodega y le puede llegar en la ${route()}. ¿Se lo agrego al carrito para que pague en línea, o prefiere que le envíe el enlace de pago por WhatsApp?`, 'Perfecto. Cualquier duda con la instalación me escribe aquí mismo; su conversación queda guardada.', 'Con gusto. Que tenga buen día.'];
      setTimeout(() => human(who, replies.at(Math.min(turn++, replies.length - 1))), 700); }}, input, el('button', {class:'btn btn-primary btn-sm', type:'submit'}, 'Enviar')), el('button', {class:'link small', type:'button', onclick: chatStart}, 'Volver al asistente'));
    input.focus();
  }, 1200);
}
// ---------- Preguntas libres: Gemini propone y un asesor aprueba (control 8) ----------
// The question goes to POST /api/chat/consultas. The customer only ever sees the reply an
// advisor approved in the bandeja, fetched from GET /api/chat/conversaciones/<token>.
// The conversation token, the consent and the questions awaiting a reply live in localStorage.
const CHAT_KEY = 'carsystem-chat';
const chatStore = () => { try { return JSON.parse(localStorage.getItem(CHAT_KEY)) || {}; } catch (e) { return {}; } };
const chatSave = (d) => { try { localStorage.setItem(CHAT_KEY, JSON.stringify(d)); } catch (e) { /* sin almacenamiento: dura lo que la página */ } };
const chatApi = (path, options) => CarsystemSession.api(path, options);
let chatPoll = null;
async function askFree() {
  if (!chatStore().consent) {
    bot('Guardamos su pregunta para que un asesor de Carsystem la responda. ¿Autoriza el tratamiento de sus datos personales según la Ley 1581 de 2012?');
    opts([['Sí, autorizo', () => { chatSave({...chatStore(), consent: true}); askFree(); }], ['Volver', chatStart]]);
    return;
  }
  $('#chat-title').textContent = 'Pregunta a Carsystem'; $('#chat-sub').textContent = 'Un asesor confirma cada respuesta';
  $('#chat-opts').replaceChildren();
  await chatHistory();
  bot('Escríbame su pregunta sobre entregas, pagos, garantías, compatibilidad o crédito. Un asesor revisa la respuesta antes de enviársela.');
  const input = el('input', {class:'inp', id:'chat-in', maxlength:'1000', placeholder:'Escriba su pregunta', autocomplete:'off', 'aria-label':'Pregunta para Carsystem'});
  const send = el('button', {class:'btn btn-primary btn-sm', type:'submit'}, 'Enviar');
  $('#chat-opts').replaceChildren(el('form', {class:'chat-form', onsubmit: async (e) => {
    e.preventDefault(); const q = input.value.trim(); if (!q) return;
    me(q); input.value = ''; send.disabled = true;
    try { await sendQuestion(q); } finally { send.disabled = false; input.focus(); }
  }}, input, send), el('button', {class:'link small', type:'button', onclick: chatStart}, 'Volver al menú'));
  input.focus();
}
// Shows the earlier questions of this browser's conversation, with the replies already approved.
async function chatHistory() {
  const st = chatStore(); if (!st.conv) return;
  let list; try { list = await chatApi(`/api/chat/conversaciones/${encodeURIComponent(st.conv)}`); } catch (e) { return; }
  if (!list.length) return;
  sys('Sus preguntas anteriores');
  list.forEach((m) => { me(m.pregunta); if (m.estado === 'respondida') human(m.asesor || 'Carsystem', m.respuesta); else sys('En revisión por un asesor'); });
  chatSave({...st, pending: list.filter((m) => m.estado === 'pendiente').map((m) => m.consulta_id)});
}
async function sendQuestion(q, retried) {
  const st = chatStore();
  const body = {pregunta: q, acepta_ley1581: true, conversacion: st.conv || null, nombre: state.user ? state.user.name : null};
  try {
    const r = await chatApi('/api/chat/consultas', {method:'POST', headers:{'Content-Type':'application/json'}, body: JSON.stringify(body)});
    chatSave({...st, conv: r.conversacion, pending: [...(st.pending || []), r.consulta_id]});
    sys('Recibida. Un asesor revisa la respuesta y se la envía aquí.');
    if (!isOpen()) bot('Estamos fuera de horario: le respondemos desde las 8:00 a. m. Puede cerrar esta ventana; la respuesta le espera aquí.');
    startChatPolling();
  } catch (e) {
    // The server forgot this conversation (for example, the database was rebuilt): start a new one.
    if (e.status === 404 && st.conv && !retried) { chatSave({...st, conv: null, pending: []}); return sendQuestion(q, true); }
    if (e.status === 429) { bot(e.message || 'Demasiadas preguntas seguidas. Intente en un minuto.'); return; }
    bot('No pudimos enviar su pregunta. Puede intentarlo de nuevo, ver las preguntas frecuentes o hablar con un asesor.');
    opts([['Intentar de nuevo', askFree], ['Preguntas frecuentes', faqBot], ['Hablar con un asesor', () => advisorChat(q), 'opt-alt']]);
  }
}
function startChatPolling() { if (!chatPoll) chatPoll = setInterval(checkReplies, 8000); }
// Shows each reply as soon as an advisor approves it. Stops once nothing is pending.
async function checkReplies() {
  const st = chatStore(), pending = st.pending || [];
  if (!st.conv || !pending.length) { clearInterval(chatPoll); chatPoll = null; return; }
  if (document.hidden) return;
  let list; try { list = await chatApi(`/api/chat/conversaciones/${encodeURIComponent(st.conv)}`); } catch (e) { return; }
  const done = list.filter((m) => m.estado === 'respondida' && pending.includes(m.consulta_id));
  if (!done.length) return;
  done.forEach((m) => human(m.asesor || 'Carsystem', m.respuesta));
  chatSave({...st, pending: pending.filter((id) => !done.some((m) => m.consulta_id === id))});
  if ($('#assistant').hidden) toast('Un asesor respondió su pregunta. Abra el asistente para verla.');
}
function callback(slot) { bot(`Listo: un asesor le llama mañana entre ${slot}. Su caso ya quedó en la bandeja con su vehículo.`); opts([['Empezar de nuevo', chatStart]]); toast('Llamada agendada (simulado).'); }
function openWhatsApp(text) {
  if (!CONFIG.whatsapp) { toast('Número oficial de WhatsApp pendiente de configurar. En producción abre wa.me con el origen ' + (activeCampaign || 'WEB') + '.'); return; }
  window.open('https://wa.me/' + CONFIG.whatsapp + '?text=' + encodeURIComponent((text || 'Hola, quisiera consultar un repuesto.') + ' Origen: ' + (activeCampaign || 'WEB')), '_blank', 'noopener,noreferrer');
}
function renderWays() {
  const box = $('#ways'); if (!box) return;
  const open = isOpen();
  $$('.adv-online').forEach((n) => { n.className = 'adv-online ' + (open ? 'on' : 'off'); n.textContent = open ? `${ADVISORS.join(' y ')} en línea · espera aprox. 3 min` : 'Cerrado · abrimos a las 8:00 a. m.'; });
  const way = (ic, t, sub, btn, fn, cls) => el('div', {class:'way'}, icon(ic, 20), el('div', {}, el('b', {}, t), el('span', {class:'small muted'}, sub)), el('button', {class:'btn btn-sm ' + (cls || ''), onclick: fn}, btn));
  box.replaceChildren(
    way('chat', 'Chat en vivo', open ? 'Le atiende una persona aquí mismo' : 'Deje su caso y le llamamos', open ? 'Chatear' : 'Agendar', () => advisorChat(), 'btn-steel'),
    way('wa', 'WhatsApp', CONFIG.whatsapp ? 'Atención por WhatsApp' : 'Número pendiente de configurar', 'Abrir', () => openWhatsApp()),
    way('phone', 'Llamada', open ? '[Teléfono del mostrador] · lunes a sábado' : 'Agende una llamada para mañana', open ? 'Llamar' : 'Agendar', () => open ? toast('En producción marca al mostrador de Guayabal.') : advisorChat()));
}

// ---------- Preguntas frecuentes ----------
function renderFaq() {
  const box = $('#faq-list'); if (!box) return;
  const q = ($('#faq-q')?.value || '').trim().toLowerCase(), topics = ['Todas', ...new Set(FAQ.map((f) => f.t))];
  state.faqTopic = state.faqTopic || 'Todas';
  if ($('#faq-nav')) $('#faq-nav').replaceChildren(...topics.map((t) => el('button', {type:'button', class:'pill', 'aria-pressed': String(state.faqTopic === t), onclick: () => { state.faqTopic = t; renderFaq(); }}, t, el('small', {class:'num'}, String(t === 'Todas' ? FAQ.length : FAQ.filter((f) => f.t === t).length)))));
  const list = FAQ.filter((f) => (state.faqTopic === 'Todas' || f.t === state.faqTopic) && (!q || (f.q + ' ' + f.a.join(' ')).toLowerCase().includes(q)));
  box.replaceChildren(...(list.length ? list.map((f, i) => el('details', {class:'q', open: i === 0 && !q ? true : null}, el('summary', {}, el('span', {}, f.q)), el('div', {class:'ans'}, el('span', {class:'topic'}, f.t), ...f.a.map((a) => el('p', {}, a)))))
    : [el('div', {class:'empty'}, el('p', {}, 'No encontramos preguntas con esa palabra.'), el('button', {class:'btn btn-primary', onclick: () => advisorChat('Pregunta no resuelta en FAQ')}, 'Preguntarle a un asesor'))]));
}

// ---------- Inicio ----------
function renderHome() {
  $$('.home-open').forEach((n) => { n.textContent = isOpen() ? 'Abierto ahora · asesores en línea' : 'Cerrado ahora · deje su caso y le respondemos desde las 8:00 a. m.'; n.dataset.open = isOpen() ? '1' : '0'; });
  if ($('#home-cats') && SKIN.categoryTile) $('#home-cats').replaceChildren(...CATS.map(SKIN.categoryTile));
  if ($('#home-featured')) $('#home-featured').replaceChildren(...(SKIN.featured || ['FR-101', 'SU-301', 'EL-401', 'MO-202']).map((s) => SKIN.productCard(bySku(s))));
  if ($('#p-garage')) {
    const v = state.user && state.user.vehicle;
    $('#p-garage').replaceChildren(v ? el('div', {class:'garage'}, icon('car', 22), el('div', {}, el('span', {class:'small muted'}, 'Su vehículo'), el('b', {}, v.join(' '))), el('button', {class:'btn btn-sm btn-line', onclick: () => { Object.assign(F, {marca:v[0], modelo:v[1], anio:String(v[2]), cat:''}); syncFinder(); renderCatalog(); location.hash = '#catalogo'; }}, 'Ver repuestos compatibles'))
      : el('div', {class:'garage'}, icon('car', 22), el('div', {}, el('b', {}, 'Guarde su vehículo'), el('span', {class:'small muted'}, state.user ? 'Elija marca, modelo y año en el catálogo para ver repuestos compatibles' : 'Ingrese para ver repuestos compatibles y sus pedidos')), state.user ? el('a', {class:'btn btn-sm btn-line', href:'#catalogo'}, 'Elegir vehículo') : el('button', {class:'btn btn-sm btn-line', onclick: () => loginModal()}, 'Ingresar')));
  }
}

// ---------- Arranque ----------
// Actualiza PRODUCTS con productos + inventario del backend. Sin backend se usan los datos locales.
async function syncCatalog() {
  try {
    const res = await fetch('/api/catalogo', {cache:'no-store'});
    if (!res.ok) throw new Error(res.status + ' ' + res.statusText);
    for (const r of await res.json()) {
      const p = bySku(r.sku); if (!p) continue;  // compatibilidad estructurada (fits) y sistema siguen en el front
      Object.assign(p, {name: r.producto, price: r.precio_cop, brand: r.marca ?? p.brand, spec: r.especificacion ?? p.spec, compat: r.compatibilidad ?? p.compat,
        warranty: r.garantia_meses ?? p.warranty, min: r.stock_minimo ?? p.min, stockDb: r.stock, repo: r.tiempo_reposicion_dias ?? p.repo, imagen: r.imagen || ''});
    }
    renderAll();
  } catch (e) { console.warn('Catálogo del backend no disponible; se usan datos locales.', e); }
}
function renderAll() { renderUser(); renderHome(); renderCatalog(); renderTaller(); renderTracking(); renderWays(); renderFaq(); renderCartAll(); if (SKIN.render) SKIN.render(); }
async function bootCommerce() {
  load(); await restoreSession(); mountOverlays(); mountAssistant(); hydrateIcons();
  App.render = renderAll;
  $$('.js-cart').forEach((b) => b.addEventListener('click', openDrawer));
  $$('.js-login').forEach((b) => b.addEventListener('click', () => state.user ? signOut() : staffUser ? (location.href = 'carsystem-admin.html') : loginModal()));
  $$('.js-quote').forEach((b) => b.addEventListener('click', () => requestQuote()));
  $$('.js-wa').forEach((b) => b.addEventListener('click', () => openWhatsApp()));
  $$('.js-assist').forEach((b) => b.addEventListener('click', () => { toggleAssistant(true); }));
  $$('.js-reset').forEach((b) => b.addEventListener('click', resetDemo));
  $('#faq-q') && $('#faq-q').addEventListener('input', renderFaq);
  bindSimTime('#sim-time'); bindCatalogFilters(); bindQuickOrder(); bindTracking();
  if (state.user && state.user.vehicle) { const [b, m, y] = state.user.vehicle; Object.assign(F, {marca:b, modelo:m, anio:String(y)}); syncFinder(); }
  App.route = router(SKIN.views, (v) => { renderUser(); if (SKIN.onRoute) SKIN.onRoute(v); }, guardView);
  renderAll(); chatStart(); syncCatalog();
  if ((chatStore().pending || []).length) startChatPolling();  // replies approved while away
  if (activeCampaign) { location.hash = '#inicio'; requestQuote(); }
}

bootCommerce();
