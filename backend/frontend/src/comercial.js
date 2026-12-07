'use strict';
// Portal comercial de Carsystem. Every product, price, vehicle, FAQ, request and order comes
// from the FastAPI backend:
//   GET  /api/catalogo                    products, stock, images, compatibility, segment prices
//   GET  /api/portal/faq                  general questions of the knowledge base
//   GET  /api/portal/campanas/{codigo}    campaign code of the entry link (?c=)
//   POST /api/portal/solicitudes          quote or cart (automatic price when there is stock)
//   GET  /api/portal/cuenta, /pedidos     customer account, requests and purchases
//   /api/chat/...                         questions answered by an advisor (chat.py)
// Only the cart lives in the browser (localStorage) until it is sent.

// ===== Configuración del negocio =====
// Official WhatsApp number, with country code and without + or spaces. Empty: the WhatsApp
// buttons stay hidden. Do not make one up.
const CONFIG = Object.freeze({whatsapp: ''});
// Hours, routes and delivery from the knowledge base (base_conocimiento):
// KB-03 hours, KB-09 delivery routes, KB-08 delivery cost.
const BUSINESS = Object.freeze({
  timeZone: 'America/Bogota',
  hours: {1: [8, 18], 2: [8, 18], 3: [8, 18], 4: [8, 18], 5: [8, 18], 6: [8, 13]},  // weekday -> [open, close)
  routes: [[10 * 60, 'ruta de las 10:00 a. m. de hoy'], [15 * 60, 'ruta de las 3:00 p. m. de hoy']],
  deliveryParticular: 8000,  // Medellín; other cities are quoted before confirming. Talleres: no cost.
});
const CLIENT_ROLES = Object.freeze({cliente_taller: 'taller', cliente_particular: 'particular'});
const CLIENT_VIEW = Object.freeze({taller: 'talleres', particular: 'particulares'});
const SEGMENT = Object.freeze({taller: 'Taller', particular: 'Particular'});
const CART_KEY = 'carsystem-carrito';
const CAMPAIGN_KEY = 'carsystem-campana';
const GENERIC_IMG = 'src/img/producto-generico.jpg';

// ===== Utilidades de interfaz =====
// Native replaceChildren writes "null" for null children: skip empty ones.
const _rc = Element.prototype.replaceChildren; Element.prototype.replaceChildren = function (...k) { return _rc.apply(this, k.flat().filter((x) => x !== null && x !== undefined && x !== false)); };
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const el = (tag, attrs = {}, ...kids) => { const n = document.createElement(tag); for (const [k, v] of Object.entries(attrs || {})) { if (k === 'class') n.className = v; else if (k.startsWith('on') && typeof v === 'function') n.addEventListener(k.slice(2), v); else if (v !== null && v !== undefined && v !== false) n.setAttribute(k, v === true ? '' : v); } for (const c of kids.flat()) { if (c === null || c === undefined || c === false) continue; n.append(c.nodeType ? c : document.createTextNode(String(c))); } return n; };
const cop = (v) => '$' + Math.round(v).toLocaleString('es-CO');
const MONTHS = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
const fmtDate = (s) => { if (!s) return '—'; const [y, m, d] = String(s).slice(0, 10).split('-').map(Number); return d ? `${d} ${MONTHS[m - 1]} ${y}` : s; };
const ICON = {
  search:'<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>', cart:'<path d="M3 4h2l2.4 11.2a2 2 0 0 0 2 1.6h7.7a2 2 0 0 0 2-1.5L21 8H6.2"/><circle cx="10" cy="20" r="1.3"/><circle cx="17" cy="20" r="1.3"/>',
  user:'<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>', chat:'<path d="M21 12a8 8 0 0 1-11.7 7.1L4 20l1-4.9A8 8 0 1 1 21 12z"/>',
  wa:'<path d="M3 21l1.6-4.6A8.5 8.5 0 1 1 8 19.6L3 21z"/><path d="M9 10c.5 2 2 3.5 4 4l1.2-1.2 2 .8-.5 2c-3.6 0-7.5-3.9-7.5-7.5l2-.5.8 2L9 10z"/>',
  truck:'<path d="M3 6h11v10H3zM14 9h4l3 3v4h-7"/><circle cx="7" cy="18" r="1.8"/><circle cx="17" cy="18" r="1.8"/>', doc:'<path d="M6 3h9l4 4v14H6z"/><path d="M14 3v5h5M9 13h7M9 17h5"/>',
  clock:'<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>', check:'<path d="m5 12 5 5 9-11"/>', shield:'<path d="M12 3 4 6v6c0 5 3.5 8 8 9 4.5-1 8-4 8-9V6z"/>',
  car:'<path d="M5 16V11l2-5h10l2 5v5"/><path d="M3 16h18v3H3z"/><circle cx="7.5" cy="13" r="1"/><circle cx="16.5" cy="13" r="1"/>',
};
const icon = (name, size = 18) => { const s = el('span', {class:'ico', 'aria-hidden':'true'}); s.innerHTML = `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">${ICON[name] || ''}</svg>`; return s; };
const chip = (text, tone = '', extra = '') => el('span', {class:`chip ${tone ? 'chip-' + tone : ''} ${extra}`.trim()}, text);
let toastT; const toast = (t, tone) => { const n = $('#toast'); if (!n) return; n.textContent = t; n.dataset.tone = tone || ''; n.hidden = false; clearTimeout(toastT); toastT = setTimeout(() => { n.hidden = true; }, 3600); };
const api = (path, options) => CarsystemSession.api(path, options);
const postJson = (path, body) => api(path, {method:'POST', headers:{'Content-Type':'application/json'}, body: JSON.stringify(body)});
const errorText = (e, fallback) => e.status === undefined ? 'No se pudo conectar con el servidor. Intente de nuevo.' : e.status === 429 || e.status === 422 ? e.message : fallback;
function hydrateIcons(root = document) { $$('[data-ico]', root).forEach((n) => { if (!n.querySelector('.ico')) n.prepend(icon(n.dataset.ico, Number(n.dataset.size) || 18)); }); }

// ===== Horario y rutas (hora de Colombia) =====
function bogotaNow() {
  const parts = Object.fromEntries(new Intl.DateTimeFormat('en-US', {timeZone: BUSINESS.timeZone, weekday:'short', hour:'numeric', minute:'numeric', hourCycle:'h23'}).formatToParts(new Date()).map((p) => [p.type, p.value]));
  return {day: ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].indexOf(parts.weekday), min: Number(parts.hour) * 60 + Number(parts.minute)};
}
function isOpen() { const {day, min} = bogotaNow(), h = BUSINESS.hours[day]; return !!h && min >= h[0] * 60 && min < h[1] * 60; }
function route() {
  const {day, min} = bogotaNow();
  if (BUSINESS.hours[day]) for (const [limit, text] of BUSINESS.routes) if (min < limit) return text;
  return 'primera ruta del siguiente día hábil';
}
const closedText = 'le respondemos desde las 8:00 a. m. del siguiente día hábil';

// ===== Estado =====
const state = {
  products: [], catalogError: false,
  user: null,     // customer from /auth/me + /api/portal/cuenta
  pedidos: null,  // /api/portal/pedidos of the customer
  faq: [],
  cart: [], pending: null, tq: '', tCat: 'Todos', faqTopic: 'Todas',
  campaign: null, // {codigo_campana, nombre, segmento}
};
let staffUser = null;  // staff logged in with a non-customer role
const App = {render: () => {}, route: () => {}};
const bySku = (s) => state.products.find((p) => p.sku === s);
const loadCart = () => { try { const c = JSON.parse(localStorage.getItem(CART_KEY)); return Array.isArray(c) ? c.filter((l) => l && typeof l.sku === 'string' && l.qty > 0) : []; } catch (e) { return []; } };
const saveCart = () => { try { localStorage.setItem(CART_KEY, JSON.stringify(state.cart)); } catch (e) { /* sin almacenamiento: el carrito dura lo que la página */ } };
function commit() { saveCart(); App.render(); }

// ===== Catálogo =====
// Vehicles (brand -> models) from the compatibility of every product.
function vehicles() {
  const v = {};
  state.products.forEach((p) => p.vehiculos.forEach((x) => { (v[x.marca] = v[x.marca] || new Set()).add(x.modelo); }));
  return Object.fromEntries(Object.keys(v).sort().map((b) => [b, [...v[b]].sort()]));
}
function yearRange() {
  const all = state.products.flatMap((p) => p.vehiculos);
  if (!all.length) return [];
  const lo = Math.min(...all.map((x) => x.anio_desde)), hi = Math.max(...all.map((x) => x.anio_hasta));
  return Array.from({length: hi - lo + 1}, (_, i) => hi - i);
}
const categories = () => [...new Set(state.products.map((p) => p.cat).filter(Boolean))].sort();
// true, false, or 'confirmar' when the product has no structured compatibility.
const fitsVehicle = (p, marca, modelo, anio) => !p.vehiculos.length ? 'confirmar' : p.vehiculos.some((x) => x.marca === marca && x.modelo === modelo && (!anio || (anio >= x.anio_desde && anio <= x.anio_hasta)));
const userSegment = () => state.user ? SEGMENT[state.user.type] : null;
const priceFor = (p, segment = userSegment()) => (segment && p.segmentPrices[segment]) || p.price;
const stockState = (p) => { const n = p.stock ?? 0; return n === 0 ? ['Agotado', 'bad'] : p.min !== null && n <= p.min ? [`Pocas unidades (${n})`, 'warn'] : [`Disponible (${n})`, 'ok']; };
function photo(p, small) {
  const box = el('div', {class:'ph' + (small ? ' ph-sm' : ''), role:'img', 'aria-label': `Imagen de ${p ? p.name : 'producto'}`});
  const img = el('img', {src: (p && p.imagen) || GENERIC_IMG, alt:'', loading:'lazy'});
  img.addEventListener('error', () => { if (!img.src.endsWith(GENERIC_IMG)) img.src = GENERIC_IMG; });
  box.append(img);
  if (!small && !(p && p.imagen)) box.append(el('span', {class:'tag'}, 'Imagen genérica'));
  return box;
}
async function loadCatalog() {
  try {
    const rows = await api('/api/catalogo');
    state.products = rows.map((r) => ({sku: r.sku, name: r.producto, cat: r.categoria, price: r.precio_cop, segmentPrices: r.precios_segmento || {}, brand: r.marca || '—',
      spec: r.especificacion || '', compat: r.compatibilidad || '', vehiculos: r.vehiculos || [], warranty: r.garantia_meses, stock: r.stock, min: r.stock_minimo,
      repo: r.tiempo_reposicion_dias, imagen: r.imagen || '', featured: !!r.destacado}));
    state.catalogError = false;
  } catch (e) { console.warn('Catálogo no disponible', e); state.catalogError = true; }
  state.cart = state.cart.filter((l) => !state.products.length || bySku(l.sku));
}
async function loadFaq() { try { state.faq = await api('/api/portal/faq'); } catch (e) { state.faq = []; console.warn('Preguntas frecuentes no disponibles', e); } }
const catalogFailed = () => el('div', {class:'empty'}, el('p', {}, 'No pudimos cargar el catálogo en este momento.'), el('button', {class:'btn btn-primary', onclick: async () => { await loadCatalog(); afterCatalog(); }}, 'Intentar de nuevo'));

// ===== Superposiciones (modal, carrito, aviso) =====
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

// ===== Rutas por hash =====
// guard(v) returns the view to show instead of v (or v itself when allowed).
function router(views, onChange, guard) {
  const go = () => {
    const h = location.hash.slice(1).split('?')[0];
    let v = views.includes(h) ? h : views[0];
    if (guard) { const g = guard(v); if (g !== v) { v = g; history.replaceState(null, '', '#' + v); } }
    $$('section[data-view]').forEach((s) => { s.hidden = s.dataset.view !== v; });
    $$('[data-nav]').forEach((a) => { if (a.dataset.nav === v) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current'); });
    document.body.dataset.page = v; window.scrollTo(0, 0); if (onChange) onChange(v);
  };
  window.addEventListener('hashchange', go); go();
  return go;
}

// ===== Tarjetas y filtros =====
const F = {marca:'', modelo:'', anio:'', cat:'', q:'', sort:'rel', stock:false, brands:new Set()};
const vehLabel = () => F.marca && F.modelo ? `${F.marca} ${F.modelo}${F.anio ? ' ' + F.anio : ''}` : null;
const fitNote = (p) => !p.vehiculos.length ? 'Compatibilidad según el vehículo: un asesor la confirma antes del despacho.' : `Sirve para: ${p.compat || p.vehiculos.map((x) => `${x.marca} ${x.modelo}`).join(', ')}`;
function priceLine(p) {
  const own = priceFor(p), taller = p.segmentPrices.Taller;
  return el('div', {class:'price num'}, cop(own),
    own < p.price ? el('small', {}, `Su precio · lista ${cop(p.price)}`) : !state.user && taller ? el('small', {}, `Talleres: ${cop(taller)}`) : null);
}
function productCard(p) {
  const [txt, tone] = stockState(p);
  return el('article', {class:'pc', tabindex:'0', onclick: () => productDetail(p.sku), onkeydown: (e) => { if (e.key === 'Enter') productDetail(p.sku); }},
    photo(p),
    el('div', {class:'pc-body'},
      el('div', {class:'pc-meta'}, el('span', {class:'mono'}, `${p.sku} · ${p.brand}`), chip(txt, tone)),
      el('h3', {}, p.name), el('div', {class:'spec'}, p.spec),
      el('div', {class:'pc-foot'}, priceLine(p), el('button', {class:'btn btn-line btn-sm', type:'button', onclick: (e) => { e.stopPropagation(); addToCart(p.sku, 1); }}, 'Agregar')),
      el('div', {class:'compat'}, fitNote(p))));
}
function categoryTile(cat) {
  const list = state.products.filter((p) => p.cat === cat), rep = list.find((p) => p.imagen) || list[0];
  return el('button', {class:'cat', type:'button', onclick: () => goCat(cat)}, photo(rep), el('div', {}, el('b', {}, cat), el('span', {}, `${list.length} referencia${list.length === 1 ? '' : 's'}`)));
}
function filteredProducts() {
  const anio = Number(F.anio) || null, q = F.q.trim().toLowerCase();
  let list = state.products.filter((p) => (!F.cat || p.cat === F.cat) && (!F.marca || !F.modelo || fitsVehicle(p, F.marca, F.modelo, anio)) && (!F.brands.size || F.brands.has(p.brand)) && (!F.stock || (p.stock ?? 0) > 0)
    && (!q || `${p.sku} ${p.name} ${p.brand} ${p.cat} ${p.compat}`.toLowerCase().includes(q)));
  if (F.sort === 'price-asc') list = list.slice().sort((a, b) => priceFor(a) - priceFor(b));
  if (F.sort === 'price-desc') list = list.slice().sort((a, b) => priceFor(b) - priceFor(a));
  if (F.sort === 'stock') list = list.slice().sort((a, b) => (b.stock ?? 0) - (a.stock ?? 0));
  return list;
}
function fillModels(selBrand, selModel) {
  const fm = $(selBrand), fo = $(selModel); if (!fm || !fo) return;
  fo.replaceChildren(el('option', {value:''}, fm.value ? 'Todos los modelos' : 'Modelo'), ...(vehicles()[fm.value] || []).map((m) => el('option', {}, m))); fo.disabled = !fm.value;
}
function setupFinder(prefix) {
  const fm = $(`#${prefix}-marca`), fa = $(`#${prefix}-anio`), fc = $(`#${prefix}-cat`);
  if (!fm) return;
  fm.replaceChildren(el('option', {value:''}, 'Marca'), ...Object.keys(vehicles()).map((b) => el('option', {}, b)));
  if (fa) fa.replaceChildren(el('option', {value:''}, 'Año'), ...yearRange().map((y) => el('option', {}, String(y))));
  if (fc) fc.replaceChildren(el('option', {value:''}, 'Todos los sistemas'), ...categories().map((c) => el('option', {}, c)));
  fillModels(`#${prefix}-marca`, `#${prefix}-modelo`);
}
function syncFinder() {
  ['f', 'hs'].forEach((pre) => { const fm = $(`#${pre}-marca`); if (!fm) return; fm.value = F.marca; fillModels(`#${pre}-marca`, `#${pre}-modelo`); $(`#${pre}-modelo`).value = F.modelo; if ($(`#${pre}-anio`)) $(`#${pre}-anio`).value = F.anio; if ($(`#${pre}-cat`)) $(`#${pre}-cat`).value = F.cat; });
  if ($('#f-q')) $('#f-q').value = F.q;
}
function bindCatalogFilters() {
  $$('#f-marca, #hs-marca').forEach((s) => s.addEventListener('change', () => fillModels(`#${s.id}`, `#${s.id.replace('marca', 'modelo')}`)));
  const read = () => { F.marca = $('#f-marca').value; F.modelo = $('#f-modelo').value; F.anio = $('#f-anio').value; renderCatalog(); };
  ['#f-marca', '#f-modelo', '#f-anio'].forEach((s) => $(s) && $(s).addEventListener('change', read));
  $('#f-q') && $('#f-q').addEventListener('input', (e) => { F.q = e.target.value; renderCatalog(); });
  $('#f-sort') && $('#f-sort').addEventListener('change', (e) => { F.sort = e.target.value; renderCatalog(); });
  $('#f-stock') && $('#f-stock').addEventListener('change', (e) => { F.stock = e.target.checked; renderCatalog(); });
  $('#home-search') && $('#home-search').addEventListener('submit', (e) => { e.preventDefault(); F.marca = $('#hs-marca').value; F.modelo = $('#hs-modelo').value; F.anio = $('#hs-anio').value; F.cat = $('#hs-cat').value; syncFinder(); renderCatalog(); location.hash = '#catalogo'; });
  $$('.js-search').forEach((f) => f.addEventListener('submit', (e) => { e.preventDefault(); F.q = f.querySelector('input').value; syncFinder(); renderCatalog(); location.hash = '#catalogo'; }));
}
function goCat(cat) { F.cat = cat; syncFinder(); renderCatalog(); location.hash = '#catalogo'; }
function clearFilters() { Object.assign(F, {marca:'', modelo:'', anio:'', cat:'', q:'', stock:false}); F.brands.clear(); if ($('#f-stock')) $('#f-stock').checked = false; syncFinder(); renderCatalog(); }
function renderCatalog() {
  const box = $('#catalog-grid'); if (!box) return;
  if (state.catalogError) { box.replaceChildren(catalogFailed()); return; }
  const list = filteredProducts(), veh = vehLabel(), all = state.products;
  $('#catalog-title').textContent = veh ? `Repuestos para su ${veh}` : F.cat || 'Todos los repuestos';
  $('#catalog-count').textContent = `${list.length} de ${all.length} referencias`;
  $('#f-cats').replaceChildren(...['', ...categories()].map((c) => el('button', {type:'button', class:'cat-opt', 'aria-pressed': String(F.cat === c), onclick: () => { F.cat = c; syncFinder(); renderCatalog(); }}, el('span', {}, c || 'Todos'), el('small', {class:'num'}, String(c ? all.filter((p) => p.cat === c).length : all.length)))));
  $('#f-brands').replaceChildren(...[...new Set(all.map((p) => p.brand))].sort().map((b) => el('label', {class:'check'}, el('input', {type:'checkbox', checked: F.brands.has(b), onchange: (e) => { e.target.checked ? F.brands.add(b) : F.brands.delete(b); renderCatalog(); }}), el('span', {}, b), el('small', {class:'num muted'}, String(all.filter((p) => p.brand === b).length)))));
  const chips = [];
  if (veh) chips.push(['Vehículo: ' + veh, () => { F.marca = F.modelo = F.anio = ''; }]);
  if (F.cat) chips.push(['Sistema: ' + F.cat, () => { F.cat = ''; }]);
  if (F.q) chips.push([`“${F.q}”`, () => { F.q = ''; }]);
  F.brands.forEach((b) => chips.push(['Marca: ' + b, () => F.brands.delete(b)]));
  if (F.stock) chips.push(['Solo disponibles', () => { F.stock = false; $('#f-stock').checked = false; }]);
  $('#f-active').replaceChildren(...chips.map(([t, fn]) => el('button', {type:'button', class:'fchip', onclick: () => { fn(); syncFinder(); renderCatalog(); }}, t, el('span', {'aria-hidden':'true'}, ' ×'))), chips.length > 1 ? el('button', {type:'button', class:'link small', onclick: clearFilters}, 'Limpiar todo') : null);
  if (!list.length) { box.replaceChildren(el('div', {class:'empty'}, el('p', {}, veh ? `Aún no tenemos referencias en línea para ${veh} con esos filtros.` : 'No encontramos repuestos con esos filtros.'), el('div', {class:'row-btns'}, el('button', {class:'btn btn-primary', onclick: () => askFree(`Busco un repuesto para ${veh || 'mi vehículo'}`)}, 'Preguntar a un asesor'), el('button', {class:'btn btn-ghost', onclick: clearFilters}, 'Quitar filtros')))); return; }
  box.replaceChildren(...list.map(productCard));
}
function stepper(val, onChange, label) {
  const input = el('input', {type:'number', min:'1', value:String(val), 'aria-label': label || 'Cantidad', class:'qty-in', oninput: () => onChange && onChange(Math.max(1, Number(input.value) || 1))});
  const set = (d) => { input.value = String(Math.max(1, (Number(input.value) || 1) + d)); onChange && onChange(Number(input.value)); };
  const w = el('div', {class:'stepper'}, el('button', {type:'button', 'aria-label':'Restar uno', onclick: () => set(-1)}, '−'), input, el('button', {type:'button', 'aria-label':'Sumar uno', onclick: () => set(1)}, '+'));
  w.value = () => Math.max(1, Number(input.value) || 1); return w;
}
function productDetail(sku) {
  const p = bySku(sku); if (!p) return;
  const [txt, tone] = stockState(p); let q = 1;
  const priceBox = el('div', {class:'pd-price'});
  const drawPrice = () => { const u = priceFor(p); priceBox.replaceChildren(el('span', {class:'num big'}, cop(u * q)), el('span', {class:'muted small'}, q > 1 ? `${q} × ${cop(u)}` : 'Precio unitario · IVA incluido'),
    u < p.price ? el('span', {class:'small hint'}, `Precio de lista ${cop(p.price)}`) : !state.user && p.segmentPrices.Taller ? el('span', {class:'small hint'}, `Talleres registrados: ${cop(p.segmentPrices.Taller)} c/u`) : null); };
  const st = stepper(1, (v) => { q = v; drawPrice(); }, `Cantidad de ${p.name}`); drawPrice();
  const fits = !p.vehiculos.length ? [el('li', {}, 'Un asesor confirma la compatibilidad con su vehículo')] : p.vehiculos.map((x) => el('li', {class: F.marca === x.marca && F.modelo === x.modelo ? 'hit' : ''}, `${x.marca} ${x.modelo}`, el('span', {class:'num muted'}, `${x.anio_desde}–${x.anio_hasta}`)));
  openModal(p.name, [el('div', {class:'pd'},
    el('div', {class:'pd-media'}, photo(p)),
    el('div', {class:'pd-info'},
      el('div', {class:'pd-top'}, el('span', {class:'mono muted'}, `Ref. ${p.sku} · ${p.brand}`), chip(txt, tone)),
      el('p', {class:'pd-spec'}, p.spec), priceBox,
      el('div', {class:'pd-buy'}, st, el('button', {class:'btn btn-primary', onclick: () => { addToCart(p.sku, st.value()); closeModal(); }}, 'Agregar al carrito')),
      el('button', {class:'btn btn-ghost btn-block', onclick: () => requestQuote([{sku: p.sku, qty: st.value()}])}, 'Pedir cotización de esta referencia'),
      el('dl', {class:'pd-dl'}, el('dt', {}, 'Garantía'), el('dd', {}, p.warranty !== null ? `${p.warranty} meses` : 'Según la referencia'), el('dt', {}, 'Entrega'), el('dd', {}, route()[0].toUpperCase() + route().slice(1)), p.repo !== null ? el('dt', {}, 'Reposición') : null, p.repo !== null ? el('dd', {}, `${p.repo} días si se agota`) : null),
      el('div', {class:'pd-fit'}, el('b', {}, 'Compatibilidad'), el('ul', {}, ...fits)),
      el('p', {class:'small muted'}, '¿No está seguro? Pregúntenos con la placa o el modelo y año.'),
      el('div', {class:'row-btns'}, el('button', {class:'btn btn-sm', onclick: () => { closeModal(); askFree(`¿${p.name} (${p.sku}) le sirve a ${vehLabel() || 'mi vehículo'}?`); }}, 'Preguntar a un asesor'), waButton(`Consulta por ${p.name} (${p.sku})`, 'btn btn-sm'))))], true);
}

// ===== Carrito =====
function addToCart(sku, qty = 1) {
  const p = bySku(sku); if (!p) return;
  const l = state.cart.find((x) => x.sku === sku);
  if (l) l.qty += qty; else state.cart.push({sku, qty});
  toast(`${qty} × ${p.name} agregado${qty > 1 ? 's' : ''} al carrito`);
  $$('.js-cart').forEach((n) => { n.classList.remove('bump'); void n.offsetWidth; n.classList.add('bump'); });
  commit();
}
function setQty(sku, qty) { const l = state.cart.find((x) => x.sku === sku); if (!l) return; l.qty = Math.max(0, qty); state.cart = state.cart.filter((x) => x.qty > 0); commit(); }
function totals(lines = state.cart) {
  const sub = lines.reduce((s, l) => s + priceFor(bySku(l.sku)) * l.qty, 0);
  const ship = !lines.length || state.user?.type === 'taller' ? 0 : BUSINESS.deliveryParticular;
  return {sub, ship, total: sub + ship};
}
function cartLines() {
  if (!state.cart.length) return [el('div', {class:'empty-cart'}, el('p', {}, 'Su carrito está vacío.'), el('a', {class:'link', href:'#catalogo', onclick: closeDrawer}, 'Explorar el catálogo'))];
  return state.cart.map((l) => {
    const p = bySku(l.sku), u = priceFor(p), over = l.qty > (p.stock ?? 0);
    return el('div', {class:'line'}, photo(p, true),
      el('div', {class:'line-main'}, el('div', {class:'line-name'}, p.name), el('div', {class:'line-meta'}, `${p.sku} · ${cop(u)} c/u${u < p.price ? ' (su precio)' : ''}`),
        over ? el('div', {class:'line-warn'}, `Hay ${p.stock ?? 0} disponibles${p.repo !== null ? `; el resto llega en ${p.repo} días` : ''}. Un asesor le confirma.`) : null,
        el('div', {class:'q'}, el('button', {type:'button', 'aria-label':`Quitar una unidad de ${p.name}`, onclick: () => setQty(p.sku, l.qty - 1)}, '−'), el('span', {class:'num'}, String(l.qty)), el('button', {type:'button', 'aria-label':`Agregar una unidad de ${p.name}`, onclick: () => setQty(p.sku, l.qty + 1)}, '+'))),
      el('b', {class:'num line-total'}, cop(u * l.qty)));
  });
}
function summary() {
  const t = totals(), taller = state.user?.type === 'taller';
  return el('div', {class:'summary'},
    el('div', {class:'kv'}, el('span', {}, 'Subtotal'), el('span', {class:'num'}, cop(t.sub))),
    el('div', {class:'kv'}, el('span', {}, taller ? 'Entrega en ruta' : 'Domicilio en Medellín'), el('span', {class:'num'}, t.ship ? cop(t.ship) : 'Sin costo')),
    el('div', {class:'kv total'}, el('span', {}, 'Total estimado'), el('span', {class:'num'}, cop(t.total))),
    el('div', {class:'fine'}, `IVA incluido. El precio final y su vigencia llegan en la cotización${taller ? '' : '; fuera de Medellín el domicilio se informa antes de confirmar'}. Sale en la ${route()}.`));
}
function renderCartAll() {
  const n = state.cart.reduce((s, l) => s + l.qty, 0);
  $$('.cart-count').forEach((c) => { c.textContent = String(n); c.dataset.n = n; });
  $('#drawer-body').replaceChildren(...cartLines());
  $('#drawer-foot').replaceChildren(...(state.cart.length ? [summary(), el('button', {class:'btn btn-primary btn-block', onclick: () => { closeDrawer(); sendCart(); }}, 'Enviar pedido')] : []));
}
const sendCart = () => requestQuote(state.cart.map((l) => ({...l})), {fromCart: true});

// ===== Solicitudes: cotización y pedido (POST /api/portal/solicitudes) =====
// KB-01: reference and vehicle, name, taller or particular, and consent (Ley 1581).
// With a customer session the name, type and contact come from the account.
function requestQuote(lines, {fromCart = false} = {}) {
  if (!state.products.length) { toast('El catálogo aún no está disponible. Intente de nuevo en un momento.', 'bad'); return; }
  const u = state.user, rows = [];
  const lineBox = el('div', {class:'review'});
  const addRow = (sku = '', qty = 1) => {
    const sel = el('select', {class:'inp', required:true, 'aria-label':'Repuesto'}, el('option', {value:''}, 'Elija el repuesto'), ...state.products.map((p) => el('option', {value:p.sku, selected: p.sku === sku}, `${p.sku} · ${p.name}`)));
    const q = el('input', {class:'inp', type:'number', min:'1', max:'1000', value:String(qty), required:true, 'aria-label':'Cantidad', style:'width:90px'});
    const row = {sel, q, node: el('div', {class:'form-2'}, sel, q)};
    rows.push(row); lineBox.append(row.node);
  };
  (lines && lines.length ? lines : [{sku: '', qty: 1}]).forEach((l) => addRow(l.sku, l.qty));
  const name = el('input', {required:true, maxlength:'120', autocomplete:'name'});
  const segment = el('select', {}, el('option', {}, 'Particular'), el('option', {}, 'Taller'));
  const contact = el('input', {required:true, maxlength:'120', autocomplete:'tel', placeholder:'Celular o correo'});
  const vehicle = el('input', {maxlength:'120', placeholder:'Marca, modelo y año', value: vehLabel() || (u && u.vehicleText) || ''});
  const consent = el('input', {type:'checkbox', required:true});
  const err = el('div'), btn = el('button', {class:'btn btn-primary btn-block', type:'submit'}, fromCart ? 'Enviar pedido' : 'Enviar solicitud');
  const form = el('form', {class:'form', onsubmit: async (e) => {
    e.preventDefault();
    const lineas = rows.map((r) => ({sku: r.sel.value, cantidad: Math.max(1, Number(r.q.value) || 1)})).filter((l) => l.sku);
    if (!lineas.length) { err.replaceChildren(el('div', {class:'alert alert-bad'}, 'Elija al menos un repuesto.')); return; }
    const body = {lineas, acepta_ley1581: consent.checked, vehiculo: vehicle.value.trim() || null, codigo_campana: state.campaign ? state.campaign.codigo_campana : null};
    if (!u) Object.assign(body, {nombre: name.value.trim(), tipo_cliente: segment.value, contacto: contact.value.trim()});
    btn.disabled = true;
    try {
      const r = await postJson('/api/portal/solicitudes', body);
      if (fromCart) state.cart = [];
      commit(); showRequestResult(r);
      if (u) loadPedidos();
    } catch (ex) { err.replaceChildren(el('div', {class:'alert alert-bad'}, errorText(ex, 'No pudimos registrar su solicitud. Intente de nuevo.'))); btn.disabled = false; }
  }},
    state.campaign ? el('p', {class:'small muted'}, `Campaña: ${state.campaign.codigo_campana} · ${state.campaign.nombre}`) : null,
    el('div', {class:'f'}, 'Repuestos y cantidades', lineBox, el('button', {class:'link small', type:'button', onclick: () => addRow()}, '+ Agregar otra referencia')),
    el('label', {class:'f'}, 'Vehículo (opcional)', vehicle),
    u ? el('p', {class:'small muted'}, `Se envía a nombre de ${u.clienteName || u.name} (${SEGMENT[u.type].toLowerCase()}). Le respondemos a ${u.contactText || u.email}.`)
      : [el('div', {class:'form-2'}, el('label', {class:'f'}, 'Nombre o nombre del taller', name), el('label', {class:'f'}, 'Tipo de cliente', segment)), el('label', {class:'f'}, 'Celular o correo para responderle', contact)],
    el('label', {class:'check'}, consent, el('span', {}, 'Autorizo a Carsystem a tratar mis datos para gestionar mi cotización y pedido, según su política de tratamiento de datos (Ley 1581 de 2012).')),
    err, btn,
    el('p', {class:'small muted'}, '¿El repuesto no está en el catálogo? ', el('button', {class:'link small', type:'button', onclick: () => { closeModal(); askFree('Busco un repuesto que no está en el catálogo: '); }}, 'Escríbanos una pregunta'), '.'));
  openModal(fromCart ? 'Enviar pedido' : 'Pedir cotización', [
    el('p', {class:'muted'}, 'Si hay existencias, le damos el precio y su vigencia de inmediato. Si no, un asesor le responde' + (isOpen() ? ' en máximo 60 minutos.' : `: ${closedText}.`)), form]);
}
function showRequestResult(r) {
  const auto = r.lineas.filter((l) => l.precio_total !== null), pendientes = r.lineas.filter((l) => l.precio_total === null);
  openModal('Solicitud recibida', [
    el('div', {class:'alert alert-ok'}, `Pedido ${r.pedido} registrado.`),
    el('div', {class:'review'}, ...r.lineas.map((l) => el('div', {class:'kv'}, el('span', {}, `${l.cantidad} × ${l.producto}`), l.precio_total !== null ? el('b', {class:'num'}, cop(l.precio_total)) : chip('Lo revisa un asesor', 'steel')))),
    auto.length ? el('p', {}, `Precio vigente hasta el ${fmtDate(auto[0].vigencia_hasta)}. La cotización no aparta unidades: confírmela con un asesor para separarlas.`) : null,
    pendientes.length ? el('p', {}, isOpen() ? 'Un asesor le confirma disponibilidad y precio en máximo 60 minutos.' : `Un asesor la revisa: ${closedText}.`) : null,
    r.correo === 'enviando' ? el('p', {}, 'Le enviamos esta cotización a su correo.') : null,
    el('p', {class:'small muted'}, state.user ? 'Siga el estado en Seguimiento.' : 'Le respondemos al contacto que nos dejó.'),
    el('div', {class:'row-btns'}, state.user ? el('a', {class:'btn btn-primary', href:'#pedidos', onclick: closeModal}, 'Ver en Seguimiento') : null, el('button', {class:'btn btn-ghost', onclick: closeModal}, 'Seguir comprando'))]);
}

// ===== Cuenta (roles cliente_taller y cliente_particular) =====
// "Kia Picanto 2019" -> ['Kia', 'Picanto', 2019] when the brand and model are in the catalog.
function parseVehicle(text) {
  if (!text) return null;
  const t = ` ${text.toLowerCase()} `, year = Number((text.match(/\b(19|20)\d{2}\b/) || [])[0]) || null, v = vehicles();
  const brand = Object.keys(v).find((b) => t.includes(` ${b.toLowerCase()} `)); if (!brand) return null;
  const model = v[brand].filter((m) => t.includes(` ${m.toLowerCase()} `)).sort((a, b) => b.length - a.length)[0];
  return model ? [brand, model, year] : null;
}
async function clientFromMe(me) {
  const type = CLIENT_ROLES[me.rol]; if (!type) return null;
  const u = {type, name: me.nombre, contact: me.nombre.split(' ')[0], email: me.email};
  try {
    const c = (await api('/api/portal/cuenta')).cliente;
    if (c) Object.assign(u, {clienteName: c.nombre, contact: (c.contacto || c.nombre).split(/[ ·]/)[0], contactText: me.email, city: [c.ciudad, c.zona].filter(Boolean).join(' · '), payment: c.condicion_pago, vehicleText: type === 'particular' ? c.vehiculo_o_especialidad : null, specialty: type === 'taller' ? c.vehiculo_o_especialidad : null});
  } catch (e) { console.warn('Cuenta de cliente no disponible', e); }
  return u;
}
const ownView = () => state.user ? CLIENT_VIEW[state.user.type] : null;
async function loadPedidos() {
  if (!state.user) { state.pedidos = null; return; }
  try { state.pedidos = await api('/api/portal/pedidos'); } catch (e) { state.pedidos = null; console.warn('Pedidos no disponibles', e); }
  App.render();
}
function loginModal(then, mode = 'login') {
  state.pending = then || state.pending;
  const seg = el('div', {class:'seg', role:'group', 'aria-label':'Ingresar o crear cuenta'},
    el('button', {type:'button', 'aria-pressed': String(mode === 'login'), onclick: () => loginModal(null, 'login')}, 'Ingresar'),
    el('button', {type:'button', 'aria-pressed': String(mode === 'signup'), onclick: () => loginModal(null, 'signup')}, 'Crear cuenta'));
  if (mode === 'login') {
    const email = el('input', {id:'li-email', type:'email', required:true, autocomplete:'username', placeholder:'correo@ejemplo.com'}), pass = el('input', {id:'li-pass', type:'password', required:true, autocomplete:'current-password', placeholder:'Contraseña'});
    const err = el('div'), btn = el('button', {class:'btn btn-primary btn-block', type:'submit'}, 'Continuar');
    const form = el('form', {class:'form', onsubmit: async (e) => { e.preventDefault();
      btn.disabled = true;
      try {
        const me = await CarsystemSession.login(email.value.trim(), pass.value), u = await clientFromMe(me);
        // Customers stay in the portal; staff roles go to their internal panel.
        if (u) signIn(u); else location.href = 'carsystem-admin.html';
      } catch (ex) { err.replaceChildren(el('div', {class:'alert alert-bad'}, ex.status === 401 ? 'Correo o contraseña incorrectos.' : 'No se pudo conectar con el servidor. Intente de nuevo.')); }
      finally { btn.disabled = false; } }},
      el('label', {class:'f', for:'li-email'}, 'Correo', email), el('label', {class:'f', for:'li-pass'}, 'Contraseña', pass), err, btn);
    openModal('Ingrese a su cuenta', [seg, form, el('p', {class:'small muted'}, 'Talleres y particulares ingresan con la cuenta que les asignó Carsystem. El personal interno pasa a su panel.')]);
    setTimeout(() => email.focus(), 0);
  } else {
    // The backend has no self-registration: accounts are created by Carsystem.
    openModal('Cree su cuenta', [seg,
      el('p', {}, 'Las cuentas de taller y de particular las crea un asesor de Carsystem.'),
      el('ul', {class:'ticks'}, el('li', {}, 'Talleres: su precio de taller, pedido por referencia y seguimiento.'), el('li', {}, 'Particulares: repuestos para su vehículo, pedidos y seguimiento.')),
      el('p', {class:'small muted'}, 'El catálogo es abierto y puede pedir cotizaciones sin cuenta.'),
      el('div', {class:'row-btns'},
        el('button', {class:'btn btn-primary', type:'button', onclick: () => { closeModal(); askFree('Quisiera una cuenta de cliente en el portal. '); }}, 'Pedir una cuenta a un asesor'),
        el('a', {class:'btn btn-line', href:'#catalogo', onclick: closeModal}, 'Ver el catálogo'))]);
  }
}
function applyVehicle() { const v = state.user && state.user.vehicle; if (v) { Object.assign(F, {marca: v[0], modelo: v[1], anio: v[2] ? String(v[2]) : ''}); syncFinder(); } }
function signIn(u) {
  u.vehicle = parseVehicle(u.vehicleText);
  state.user = u; staffUser = null; closeModal();
  toast(`Hola, ${u.contact}. Sesión iniciada.`, 'ok');
  applyVehicle();
  const next = state.pending; state.pending = null;
  commit(); loadPedidos(); chatStart();
  if (next) next(); else location.hash = '#' + ownView();
  App.route();
}
function signOut() {
  CarsystemSession.logout(); state.user = null; state.pedidos = null; state.pending = null; commit(); chatStart();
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
  // A customer sees only their own view in the menu; visitors see both (they lead to the login).
  $$('[data-nav="talleres"], [data-nav="particulares"]').forEach((a) => { a.hidden = !!staffUser || (!!state.user && a.dataset.nav !== ownView()); });
}
// Route guard: catalog and public pages are open; customer views need the matching role.
function guardView(v) {
  if (v !== 'talleres' && v !== 'particulares') return v;
  if (state.user) {
    if (v === ownView()) return v;
    toast(v === 'talleres' ? 'La vista de talleres es solo para cuentas de taller.' : 'La vista de particulares es solo para cuentas de particular.');
    return ownView();
  }
  if (staffUser) toast('Esta vista es para clientes. Use el panel interno.');
  else setTimeout(() => loginModal(() => { location.hash = '#' + v; }), 0);
  return 'catalogo';
}
async function restoreSession() {
  let me = null;
  try { me = await CarsystemSession.me(); } catch (e) { console.warn('No se pudo validar la sesión.', e); }
  const u = me ? await clientFromMe(me) : null;
  if (u) u.vehicle = null;  // parsed once the catalog (vehicles) is loaded
  state.user = u; staffUser = me && !u ? me : null;
}

// ===== Pedidos del cliente (GET /api/portal/pedidos) =====
const STAGES = ['Recibida', 'Cotizada', 'Confirmada'];
const STAGE_OF = {abierta: 0, cotizada: 1, ganada: 2};
const ESTADO = {abierta: ['En revisión', 'steel'], cotizada: ['Cotizada', 'navy'], ganada: ['Confirmada', 'ok'], perdida: ['Cerrada', 'mute']};
function tracker(estado) {
  if (!(estado in STAGE_OF)) return null;
  const n = STAGE_OF[estado];
  return el('ol', {class:'track', style:'grid-template-columns:repeat(3,1fr)', 'aria-label':`Estado: ${ESTADO[estado][0]}`}, ...STAGES.map((s, i) => el('li', {class: i < n ? 'done' : i === n ? 'on' : ''}, el('i', {}), el('span', {}, s))));
}
// Requests grouped by web order (pedido), newest first.
function orderGroups() {
  const groups = new Map();
  (state.pedidos ? state.pedidos.solicitudes : []).forEach((s) => { const k = s.pedido || `S-${s.solicitud_id}`; if (!groups.has(k)) groups.set(k, []); groups.get(k).push(s); });
  return [...groups.entries()];
}
function orderBlock([id, lines]) {
  const first = lines[0], order = ['abierta', 'cotizada', 'ganada', 'perdida'];
  const estado = lines.map((l) => l.estado).sort((a, b) => order.indexOf(a) - order.indexOf(b))[0];
  const priced = lines.filter((l) => l.precio_total !== null), total = priced.reduce((s, l) => s + l.precio_total, 0);
  return el('div', {class:'order'},
    el('div', {class:'order-top'}, el('b', {}, `${id} · ${fmtDate(first.fecha_hora)}`), chip(...ESTADO[estado])),
    el('div', {class:'review'}, ...lines.map((l) => el('div', {class:'kv'}, el('span', {}, `${l.cantidad} × ${l.producto}`), l.precio_total !== null ? el('b', {class:'num'}, cop(l.precio_total)) : el('span', {class:'small muted'}, ESTADO[l.estado][0])))),
    priced.length ? el('div', {class:'small muted'}, `Cotizado: ${cop(total)} · vigente hasta ${fmtDate(priced[0].vigencia_hasta)}${priced.some((l) => l.respondida_por === 'asesor') ? ' · respondido por un asesor' : ''}`) : null,
    tracker(estado),
    el('div', {class:'row-btns'}, el('button', {class:'btn btn-sm', onclick: () => lines.forEach((l) => addToCart(l.sku, l.cantidad))}, 'Volver a pedir')));
}
function purchasesBlock() {
  const compras = state.pedidos ? state.pedidos.compras : [];
  if (!compras.length) return null;
  return el('div', {}, el('h3', {style:'margin-top:20px'}, 'Compras anteriores'),
    ...compras.slice(0, 10).map((c) => el('div', {class:'order'}, el('div', {class:'order-top'}, el('b', {}, `${c.venta_id} · ${fmtDate(c.fecha)}`), el('span', {class:'num'}, cop(c.valor_cop))),
      el('div', {class:'small muted'}, `${c.cantidad} × ${c.producto}`), el('div', {class:'row-btns'}, bySku(c.sku) ? el('button', {class:'btn btn-sm', onclick: () => addToCart(c.sku, c.cantidad)}, 'Volver a pedir') : null))));
}
function renderTracking() {
  const box = $('#my-orders'); if (!box) return;
  if (!state.user) {
    box.replaceChildren(el('div', {class:'empty'}, el('p', {}, 'Ingrese con su cuenta para ver sus solicitudes, precios y compras.'), el('button', {class:'btn btn-ghost', onclick: () => loginModal()}, 'Ingresar')));
    $('#track-help').replaceChildren(el('h3', {}, '¿Pidió sin cuenta?'), el('p', {class:'small muted'}, 'Le respondemos al celular o correo que nos dejó en la solicitud. Si tiene dudas, escríbanos.'), el('button', {class:'btn btn-line btn-sm', onclick: () => askFree('¿En qué va mi solicitud? ')}, 'Escribir una pregunta'));
    return;
  }
  const groups = orderGroups();
  box.replaceChildren(...(state.pedidos === null ? [el('p', {class:'muted'}, 'Cargando sus pedidos…')] : groups.length ? groups.map(orderBlock) : [el('p', {class:'muted'}, 'Aún no tiene solicitudes web en esta cuenta.')]), purchasesBlock());
  $('#track-help').replaceChildren(el('h3', {}, 'Cómo avanza su pedido'), el('ul', {class:'ticks'}, el('li', {}, 'Recibida: la registramos y, si hay existencias, le damos el precio.'), el('li', {}, 'Cotizada: tiene precio y vigencia; confírmela con un asesor.'), el('li', {}, 'Confirmada: le avisamos cuando sale a reparto y cuando se entrega.')),
    el('button', {class:'btn btn-line btn-sm', onclick: loadPedidos}, 'Actualizar'));
}

// ===== Talleres =====
function renderTaller() {
  const u = state.user; if (!$('#t-welcome') || !u || u.type !== 'taller') return;
  $('#t-welcome').replaceChildren(el('div', {}, el('span', {class:'eyebrow'}, 'Portal de talleres'), el('h1', {}, `Hola, ${u.clienteName || u.name}`), el('p', {class:'muted'}, [u.payment, `Entrega en la ${route()}`].filter(Boolean).join(' · '))),
    state.products.some((p) => p.segmentPrices.Taller) ? chip('Precio de taller activo', 'ok') : null);
  $('#qo-note').textContent = state.products.some((p) => p.segmentPrices.Taller) ? 'La columna "Su precio" ya aplica la regla vigente para talleres. El precio final llega en la cotización.' : 'Precio de lista. El precio final llega en la cotización.';
  $('#t-cats').replaceChildren(...['Todos', ...categories()].map((c) => el('button', {type:'button', class:'pill', 'aria-pressed': String(state.tCat === c), onclick: () => { state.tCat = c; renderTaller(); }}, c)));
  const tq = state.tq.toLowerCase();
  const rows = state.products.filter((p) => (state.tCat === 'Todos' || p.cat === state.tCat) && (!tq || `${p.sku} ${p.name} ${p.compat}`.toLowerCase().includes(tq)));
  $('#t-table').replaceChildren(
    el('thead', {}, el('tr', {}, el('th', {}, 'Producto'), el('th', {}, 'Existencias'), el('th', {class:'n'}, 'Lista'), el('th', {class:'n'}, 'Su precio'), el('th', {class:'n'}, 'Cant.'), el('th', {}, el('span', {class:'sr'}, 'Acción')))),
    el('tbody', {}, ...(rows.length ? rows.map((p) => {
      const [txt, tone] = stockState(p), qty = el('input', {class:'qty-in', type:'number', min:'1', value:'1', 'aria-label':`Cantidad de ${p.name}`});
      return el('tr', {},
        el('td', {}, el('button', {class:'prodcell', type:'button', onclick: () => productDetail(p.sku)}, photo(p, true), el('span', {}, el('b', {}, p.name), el('span', {class:'mono muted'}, `${p.sku} · ${p.brand}`), el('span', {class:'compat-line'}, p.compat)))),
        el('td', {}, chip(txt, tone)), el('td', {class:'n num'}, cop(p.price)), el('td', {class:'n num strong'}, cop(priceFor(p))), el('td', {class:'n'}, qty),
        el('td', {class:'n'}, el('button', {class:'btn btn-sm btn-line', onclick: () => addToCart(p.sku, Math.max(1, Number(qty.value) || 1))}, 'Agregar')));
    }) : [el('tr', {}, el('td', {colspan:'6', class:'muted'}, state.catalogError ? 'No pudimos cargar el catálogo.' : 'Sin referencias para ese filtro.'))])));
  $('#t-cart').replaceChildren(el('h3', {}, 'Su pedido'), ...cartLines(), state.cart.length ? el('div', {class:'t-cart-foot'}, summary(), el('button', {class:'btn btn-primary btn-block', onclick: sendCart}, 'Enviar pedido')) : null);
  $('#t-account').replaceChildren(el('h3', {}, 'Su cuenta'),
    el('dl', {class:'pd-dl'}, el('dt', {}, 'Condición de pago'), el('dd', {}, u.payment || 'Por confirmar con su asesor'), u.city ? el('dt', {}, 'Zona') : null, u.city ? el('dd', {}, u.city) : null, u.specialty ? el('dt', {}, 'Especialidad') : null, u.specialty ? el('dd', {}, u.specialty) : null),
    u.clienteName ? null : el('p', {class:'small muted'}, 'Su cuenta aún no está ligada a su ficha de cliente. Un asesor lo hace.'),
    el('div', {class:'row-btns'}, el('a', {class:'btn btn-sm', href:'#ayuda'}, 'Preguntas frecuentes'), el('button', {class:'btn btn-sm', onclick: () => askFree('Portal de talleres: ')}, 'Escribir a Carsystem')));
  const groups = orderGroups();
  $('#t-orders').replaceChildren(el('h3', {}, 'Mis pedidos'), ...(groups.length ? groups.slice(0, 3).map(orderBlock) : [el('p', {class:'small muted'}, state.pedidos === null ? 'Cargando…' : 'Aún no tiene pedidos web.')]), el('a', {class:'link small', href:'#pedidos'}, 'Ver todos'));
}
function bindQuickOrder() {
  $('#qo-form').addEventListener('submit', (e) => {
    e.preventDefault();
    const v = $('#qo-sku').value.trim().toLowerCase(), q = Math.max(1, Number($('#qo-qty').value) || 1);
    const p = state.products.find((x) => v.startsWith(x.sku.toLowerCase())) || (v.length > 2 ? state.products.find((x) => x.name.toLowerCase().includes(v)) : null);
    if (!p) { toast('No encontramos esa referencia. Revise el código o escríbanos.', 'bad'); return; }
    addToCart(p.sku, q); $('#qo-sku').value = '';
  });
  $('#t-q').addEventListener('input', (e) => { state.tq = e.target.value; renderTaller(); $('#t-q').focus(); });
}

// ===== Particulares =====
function renderParticular() {
  if (!$('#p-garage')) return;
  const u = state.user, v = u && u.vehicle;
  $('#p-garage').replaceChildren(v
    ? el('div', {class:'garage'}, icon('car', 22), el('div', {}, el('span', {class:'small muted'}, 'Su vehículo'), el('b', {}, v.filter(Boolean).join(' '))), el('button', {class:'btn btn-sm btn-line', onclick: () => { applyVehicle(); F.cat = ''; renderCatalog(); location.hash = '#catalogo'; }}, 'Ver repuestos compatibles'))
    : el('div', {class:'garage'}, icon('car', 22), el('div', {}, el('b', {}, u && u.vehicleText ? u.vehicleText : 'Su vehículo'), el('span', {class:'small muted'}, 'Elija marca, modelo y año en el catálogo para ver repuestos compatibles')), el('a', {class:'btn btn-sm btn-line', href:'#catalogo'}, 'Elegir vehículo')));
  const compatible = v ? state.products.filter((p) => fitsVehicle(p, v[0], v[1], v[2]) === true) : [];
  const picks = (compatible.length ? compatible : state.products.filter((p) => p.featured)).slice(0, 2);
  $('#p-featured').replaceChildren(...picks.map(productCard));
}
function renderWays() {
  const box = $('#ways'); if (!box) return;
  const open = isOpen();
  $$('.adv-online').forEach((n) => { n.className = 'adv-online ' + (open ? 'on' : 'off'); n.textContent = open ? 'En horario de atención' : `Fuera de horario · ${closedText}`; });
  const way = (ic, t, sub, btn, fn) => el('div', {class:'way'}, icon(ic, 20), el('div', {}, el('b', {}, t), el('span', {class:'small muted'}, sub)), el('button', {class:'btn btn-sm', onclick: fn}, btn));
  box.replaceChildren(
    way('chat', 'Escribir una pregunta', 'Un asesor revisa y le responde aquí mismo', 'Escribir', () => askFree()),
    way('doc', 'Pedir cotización', 'Precio inmediato si hay existencias', 'Cotizar', () => requestQuote()),
    CONFIG.whatsapp ? way('wa', 'WhatsApp', 'Atención por WhatsApp', 'Abrir', () => openWhatsApp()) : null);
}

// ===== WhatsApp (solo con número oficial configurado) =====
function openWhatsApp(text) {
  if (!CONFIG.whatsapp) return;
  const origin = state.campaign ? state.campaign.codigo_campana : 'WEB';
  window.open('https://wa.me/' + CONFIG.whatsapp + '?text=' + encodeURIComponent((text || 'Hola, quisiera consultar un repuesto.') + ' Origen: ' + origin), '_blank', 'noopener,noreferrer');
}
const waButton = (text, cls) => CONFIG.whatsapp ? el('button', {class: cls, type:'button', onclick: () => openWhatsApp(text)}, 'WhatsApp') : null;

// ===== Asistente =====
const chat = {data:{}};
const say = (cls, t) => { const b = $('#chat-body'); b.append(el('div', {class:'msg ' + cls}, t)); b.scrollTop = 1e6; };
const bot = (t) => say('bot', t), me = (t) => say('me', t), sys = (t) => say('sys', t);
const human = (who, t) => { const b = $('#chat-body'); b.append(el('div', {class:'msg human'}, el('b', {}, `${who} · asesor Carsystem`), t)); b.scrollTop = 1e6; };
const opts = (list) => $('#chat-opts').replaceChildren(...list.map(([label, fn, cls]) => el('button', {class:'opt ' + (cls || ''), type:'button', onclick: () => { me(label); fn(); }}, label)));
function mountAssistant() {
  const panel = el('section', {class:'assistant', id:'assistant', 'aria-labelledby':'chat-title', hidden:true},
    el('header', {class:'as-head'}, el('div', {class:'as-avatar', 'aria-hidden':'true'}, 'C'), el('div', {}, el('h2', {id:'chat-title'}, 'Asistente Carsystem'), el('span', {id:'chat-sub'}, 'Le guía en 4 preguntas'), chip('', '', 'as-status')), el('button', {class:'x', type:'button', 'aria-label':'Cerrar asistente', onclick: toggleAssistant}, '×')),
    el('div', {class:'chat-body', id:'chat-body', 'aria-live':'polite'}), el('div', {class:'chat-opts', id:'chat-opts'}));
  const fab = el('div', {class:'fabs'},
    CONFIG.whatsapp ? el('button', {class:'fab fab-wa', type:'button', 'aria-label':'Escribir por WhatsApp', onclick: () => openWhatsApp()}, icon('wa', 22)) : null,
    el('button', {class:'fab fab-chat', type:'button', id:'assistant-toggle', 'aria-expanded':'false', 'aria-controls':'assistant'}, icon('chat', 20), el('span', {}, 'Asistente')));
  document.body.append(panel, fab);
  $('#assistant-toggle').addEventListener('click', toggleAssistant);
}
function toggleAssistant(force) { const p = $('#assistant'), open = typeof force === 'boolean' ? force : p.hidden; p.hidden = !open; $('#assistant-toggle').setAttribute('aria-expanded', String(open)); document.body.classList.toggle('as-open', open); }
function chatStatus(text, tone) { const s = $('.as-status'); s.textContent = text; s.className = `chip chip-${tone} as-status`; }
function chatStart() {
  if (!$('#chat-body')) return;
  chat.data = {}; $('#chat-body').replaceChildren();
  $('#chat-title').textContent = 'Asistente Carsystem'; $('#chat-sub').textContent = 'Le guía en 4 preguntas';
  chatStatus(isOpen() ? 'En horario de atención' : 'Fuera de horario', isOpen() ? 'ok' : 'warn');
  const u = state.user;
  bot(u ? `¡Hola, ${u.contact}!` : '¡Hola! Soy el asistente de Carsystem.');
  bot(isOpen() ? 'Le ayudo a encontrar la pieza. Si prefiere, escriba su pregunta y un asesor se la responde.' : `Estamos fuera de horario: deje su pregunta o solicitud y ${closedText}.`);
  const base = [['Preguntas frecuentes', faqBot], ['Escribir una pregunta', () => askFree(), 'opt-alt']];
  if (u && u.vehicle) { const [b, m, y] = u.vehicle; chat.data = {marca:b, modelo:m, anio:y}; bot(`¿Es para su ${u.vehicle.filter(Boolean).join(' ')}?`); opts([['Sí, para ese', y ? askSys : askYear], ['Otro vehículo', askBrand], ...base]); return; }
  bot('¿Qué necesita?');
  opts([['Buscar un repuesto', askBrand], ['Estado de mi pedido', () => { bot(u ? 'Le muestro sus solicitudes en Seguimiento.' : 'Ingrese con su cuenta para verlo en Seguimiento, o escríbanos una pregunta.'); location.hash = '#pedidos'; opts([['Empezar de nuevo', chatStart]]); }], ...base]);
}
function faqBot() {
  if (!state.faq.length) { bot('Las preguntas frecuentes no están disponibles en este momento. Escríbanos su pregunta.'); opts([['Escribir una pregunta', () => askFree()], ['Volver', chatStart]]); return; }
  bot('Elija una pregunta:');
  opts([...state.faq.slice(0, 6).map((f) => [f.pregunta, () => { bot(f.respuesta); opts([['Otra pregunta', faqBot], ['Ver todas', () => { location.hash = '#ayuda'; }], ['Empezar de nuevo', chatStart]]); }]), ['Volver', chatStart]]);
}
function askBrand() {
  const v = vehicles();
  if (!Object.keys(v).length) { bot('El catálogo no está disponible en este momento. Escríbanos su pregunta.'); opts([['Escribir una pregunta', () => askFree()], ['Volver', chatStart]]); return; }
  bot('¿De qué marca es su vehículo?'); opts([...Object.keys(v).map((b) => [b, () => { chat.data.marca = b; askModel(); }]), ['Otra marca', () => askFree('Busco un repuesto para mi vehículo: '), 'opt-alt']]);
}
function askModel() { bot('¿Qué modelo?'); opts(vehicles()[chat.data.marca].map((m) => [m, () => { chat.data.modelo = m; askYear(); }])); }
function askYear() {
  const ranges = state.products.flatMap((p) => p.vehiculos).filter((x) => x.marca === chat.data.marca && x.modelo === chat.data.modelo);
  const lo = Math.min(...ranges.map((x) => x.anio_desde)), hi = Math.max(...ranges.map((x) => x.anio_hasta));
  bot('¿De qué año?'); opts([...Array.from({length: hi - lo + 1}, (_, i) => String(hi - i)).map((y) => [y, () => { chat.data.anio = Number(y); askSys(); }]), ['Otro año', () => askFree(`Busco un repuesto para ${chat.data.marca} ${chat.data.modelo} de otro año: `), 'opt-alt']]);
}
const SYS_LABEL = {Frenos:'Frenos (ruido o vibración)', Suspensión:'Suspensión (golpes)', Eléctrico:'No enciende o batería', Refrigeración:'Se recalienta', Filtros:'Mantenimiento: filtros'};
function askSys() { bot('¿Qué necesita cambiar o qué nota raro?'); opts([...categories().map((c) => [SYS_LABEL[c] || c, () => { chat.data.cat = c; suggest(); }]), ['No sé, prefiero un asesor', () => askFree(`Tengo un ${chat.data.marca} ${chat.data.modelo} ${chat.data.anio} y no sé qué repuesto necesito: `), 'opt-alt']]); }
function suggest() {
  const {marca, modelo, anio, cat} = chat.data, veh = `${marca} ${modelo} ${anio}`;
  const hits = state.products.filter((p) => p.cat === cat && fitsVehicle(p, marca, modelo, anio));
  if (!hits.length) { bot(`No tengo en línea una referencia de ${cat.toLowerCase()} para su ${veh}. Un asesor puede buscarla con nuestros proveedores.`); opts([['Preguntar a un asesor', () => askFree(`Busco ${cat.toLowerCase()} para ${veh}: `), 'opt-alt'], ['Empezar de nuevo', chatStart]]); return; }
  hits.forEach((p) => bot(`${fitsVehicle(p, marca, modelo, anio) === 'confirmar' ? 'Posible (un asesor confirma)' : 'Compatible'}: ${p.name} (${p.sku}), ${cop(priceFor(p))}. ${stockState(p)[0]}.`));
  Object.assign(F, {marca, modelo, anio: String(anio), cat}); syncFinder(); renderCatalog();
  bot('Le dejé esas referencias en el catálogo, con foto y precio. ¿Qué desea hacer?');
  opts([...hits.slice(0, 2).map((p) => [`Agregar ${p.sku} al carrito`, () => { addToCart(p.sku, 1); bot(state.user?.type === 'taller' ? `Listo. Sale en la ${route()}.` : `Listo. El domicilio en Medellín es de ${cop(BUSINESS.deliveryParticular)} y sale en la ${route()}.`); }]),
    ['Pedir cotización', () => requestQuote(hits.slice(0, 1).map((p) => ({sku: p.sku, qty: 1})))], ['Ver en el catálogo', () => { location.hash = '#catalogo'; }], ['Empezar de nuevo', chatStart]]);
}

// ===== Preguntas libres: Gemini propone y un asesor aprueba (chat.py) =====
// The customer only sees the reply an advisor approved, from GET /api/chat/conversaciones/<token>.
// The conversation token, the consent and the questions awaiting a reply live in localStorage.
const CHAT_KEY = 'carsystem-chat';
const chatStore = () => { try { return JSON.parse(localStorage.getItem(CHAT_KEY)) || {}; } catch (e) { return {}; } };
const chatSave = (d) => { try { localStorage.setItem(CHAT_KEY, JSON.stringify(d)); } catch (e) { /* sin almacenamiento: dura lo que la página */ } };
let chatPoll = null;
async function askFree(prefill) {
  toggleAssistant(true);
  if (!chatStore().consent) {
    $('#chat-body').replaceChildren();
    bot('Guardamos su pregunta para que un asesor de Carsystem la responda. ¿Autoriza el tratamiento de sus datos personales según la Ley 1581 de 2012?');
    opts([['Sí, autorizo', () => { chatSave({...chatStore(), consent: true}); askFree(prefill); }], ['Volver', chatStart]]);
    return;
  }
  $('#chat-title').textContent = 'Pregunta a Carsystem'; $('#chat-sub').textContent = 'Un asesor confirma cada respuesta';
  $('#chat-body').replaceChildren(); $('#chat-opts').replaceChildren();
  await chatHistory();
  bot('Escríbame su pregunta sobre repuestos, entregas, pagos, garantías o crédito. Un asesor revisa la respuesta antes de enviársela.');
  const input = el('input', {class:'inp', id:'chat-in', maxlength:'1000', placeholder:'Escriba su pregunta', autocomplete:'off', 'aria-label':'Pregunta para Carsystem', value: typeof prefill === 'string' ? prefill : ''});
  const send = el('button', {class:'btn btn-primary btn-sm', type:'submit'}, 'Enviar');
  $('#chat-opts').replaceChildren(el('form', {class:'chat-form', onsubmit: async (e) => {
    e.preventDefault(); const q = input.value.trim(); if (!q) return;
    me(q); input.value = ''; send.disabled = true;
    try { await sendQuestion(q); } finally { send.disabled = false; input.focus(); }
  }}, input, send), el('button', {class:'link small', type:'button', onclick: chatStart}, 'Volver al menú'));
  input.focus();
}
async function chatHistory() {
  const st = chatStore(); if (!st.conv) return;
  let list; try { list = await api(`/api/chat/conversaciones/${encodeURIComponent(st.conv)}`); } catch (e) { return; }
  if (!list.length) return;
  sys('Sus preguntas anteriores');
  list.forEach((m) => { me(m.pregunta); if (m.estado === 'respondida') human(m.asesor || 'Carsystem', m.respuesta); else sys('En revisión por un asesor'); });
  chatSave({...st, pending: list.filter((m) => m.estado === 'pendiente').map((m) => m.consulta_id)});
}
async function sendQuestion(q, retried) {
  const st = chatStore();
  const body = {pregunta: q, acepta_ley1581: true, conversacion: st.conv || null, nombre: state.user ? (state.user.clienteName || state.user.name) : null};
  try {
    const r = await postJson('/api/chat/consultas', body);
    chatSave({...st, conv: r.conversacion, pending: [...(st.pending || []), r.consulta_id]});
    sys('Recibida. Un asesor revisa la respuesta y se la envía aquí.');
    if (!isOpen()) bot(`Estamos fuera de horario: ${closedText}. Puede cerrar esta ventana; la respuesta le espera aquí.`);
    startChatPolling();
  } catch (e) {
    // The server forgot this conversation (for example, the database was rebuilt): start a new one.
    if (e.status === 404 && st.conv && !retried) { chatSave({...st, conv: null, pending: []}); return sendQuestion(q, true); }
    if (e.status === 429) { bot(e.message || 'Demasiadas preguntas seguidas. Intente en un minuto.'); return; }
    bot('No pudimos enviar su pregunta. Intente de nuevo en un momento o vea las preguntas frecuentes.');
    opts([['Intentar de nuevo', () => askFree(q)], ['Preguntas frecuentes', faqBot]]);
  }
}
function startChatPolling() { if (!chatPoll) chatPoll = setInterval(checkReplies, 8000); }
async function checkReplies() {
  const st = chatStore(), pending = st.pending || [];
  if (!st.conv || !pending.length) { clearInterval(chatPoll); chatPoll = null; return; }
  if (document.hidden) return;
  let list; try { list = await api(`/api/chat/conversaciones/${encodeURIComponent(st.conv)}`); } catch (e) { return; }
  const done = list.filter((m) => m.estado === 'respondida' && pending.includes(m.consulta_id));
  if (!done.length) return;
  done.forEach((m) => human(m.asesor || 'Carsystem', m.respuesta));
  chatSave({...st, pending: pending.filter((id) => !done.some((m) => m.consulta_id === id))});
  if ($('#assistant').hidden) toast('Un asesor respondió su pregunta. Abra el asistente para verla.');
}

// ===== Preguntas frecuentes (GET /api/portal/faq) =====
function renderFaq() {
  const box = $('#faq-list'); if (!box) return;
  const q = ($('#faq-q')?.value || '').trim().toLowerCase(), topics = ['Todas', ...new Set(state.faq.map((f) => f.tema))];
  $('#faq-nav').replaceChildren(...topics.map((t) => el('button', {type:'button', class:'pill', 'aria-pressed': String(state.faqTopic === t), onclick: () => { state.faqTopic = t; renderFaq(); }}, t, el('small', {class:'num'}, String(t === 'Todas' ? state.faq.length : state.faq.filter((f) => f.tema === t).length)))));
  const list = state.faq.filter((f) => (state.faqTopic === 'Todas' || f.tema === state.faqTopic) && (!q || `${f.pregunta} ${f.respuesta}`.toLowerCase().includes(q)));
  box.replaceChildren(...(list.length ? list.map((f, i) => el('details', {class:'q', open: i === 0 && !q ? true : null}, el('summary', {}, el('span', {}, f.pregunta)), el('div', {class:'ans'}, el('span', {class:'topic'}, f.tema), el('p', {}, f.respuesta))))
    : [el('div', {class:'empty'}, el('p', {}, state.faq.length ? 'No encontramos preguntas con esa palabra.' : 'Las preguntas frecuentes no están disponibles en este momento.'), el('button', {class:'btn btn-primary', onclick: () => askFree(q ? `${q}: ` : '')}, 'Preguntarle a un asesor'))]));
}

// ===== Inicio =====
function renderHome() {
  const open = isOpen();
  $$('.home-open').forEach((n) => { n.textContent = open ? 'Abierto ahora' : `Cerrado ahora · ${closedText}`; n.dataset.open = open ? '1' : '0'; });
  if ($('#proof-refs')) $('#proof-refs').textContent = state.products.length ? String(state.products.length) : '—';
  if (state.catalogError) { $('#home-cats').replaceChildren(catalogFailed()); $('#home-featured').replaceChildren(); return; }
  $('#home-cats').replaceChildren(...categories().map(categoryTile));
  $('#home-featured').replaceChildren(...state.products.filter((p) => p.featured).map(productCard));
  const hero = state.products.find((p) => p.featured && p.imagen) || state.products.find((p) => p.featured), st = $('#hero-stage');
  if (st) st.replaceChildren(...(hero ? [photo(hero), el('div', {class:'hero-spec'}, el('span', {}, `Ref. ${hero.sku} · ${hero.brand}`), el('b', {}, hero.name), el('span', {}, [hero.spec, hero.warranty !== null ? `garantía ${hero.warranty} meses` : null].filter(Boolean).join(' · ')))] : []));
}

// ===== Arranque =====
function renderAll() { renderUser(); renderHome(); renderCatalog(); renderTaller(); renderParticular(); renderTracking(); renderWays(); renderFaq(); renderCartAll(); }
function afterCatalog() { setupFinder('f'); setupFinder('hs'); if (state.user) { state.user.vehicle = parseVehicle(state.user.vehicleText); applyVehicle(); } syncFinder(); renderAll(); $('#sku-list').replaceChildren(...state.products.map((p) => el('option', {value:`${p.sku} · ${p.name}`}))); }
// Campaign code of the entry link (?c=IG-CMP01), checked against campanas_enlaces and kept for the session.
async function loadCampaign() {
  const params = new URLSearchParams(location.search), code = (params.get('c') || params.get('campaign') || '').trim();
  if (code) {
    try { state.campaign = await api(`/api/portal/campanas/${encodeURIComponent(code)}`); sessionStorage.setItem(CAMPAIGN_KEY, JSON.stringify(state.campaign)); return true; }
    catch (e) { console.warn('Código de campaña no válido', code); }
  }
  try { state.campaign = JSON.parse(sessionStorage.getItem(CAMPAIGN_KEY)); } catch (e) { state.campaign = null; }
  return false;
}
async function bootCommerce() {
  try { localStorage.removeItem('carsystem-demo-v2'); } catch (e) { /* datos de la versión de demostración */ }
  state.cart = loadCart();
  mountOverlays(); mountAssistant(); hydrateIcons();
  if (!CONFIG.whatsapp) $$('.js-wa').forEach((n) => { n.hidden = true; });
  $$('.js-wa').forEach((b) => b.addEventListener('click', () => openWhatsApp()));
  $$('.js-cart').forEach((b) => b.addEventListener('click', openDrawer));
  $$('.js-login').forEach((b) => b.addEventListener('click', () => state.user ? signOut() : staffUser ? (location.href = 'carsystem-admin.html') : loginModal()));
  $$('.js-quote').forEach((b) => b.addEventListener('click', () => requestQuote()));
  $$('.js-assist').forEach((b) => b.addEventListener('click', () => { toggleAssistant(true); }));
  $('#faq-q').addEventListener('input', renderFaq);
  bindCatalogFilters(); bindQuickOrder();
  const [, , fromCampaign] = await Promise.all([restoreSession(), Promise.all([loadCatalog(), loadFaq()]), loadCampaign()]);
  App.render = renderAll;
  App.route = router(['inicio', 'catalogo', 'talleres', 'particulares', 'pedidos', 'ayuda'], () => { renderUser(); }, guardView);
  afterCatalog(); chatStart(); loadPedidos();
  if ((chatStore().pending || []).length) startChatPolling();  // replies approved while away
  if (fromCampaign) requestQuote();
}

bootCommerce();
