'use strict';
// ===== Carsystem · Portal administrativo (datos en vivo) =====
// Everything shown here comes from the FastAPI backend (/api/<tabla> and
// /api/views/<vista>). Views and panels appear only when the user's role has
// the rol_permiso section that the backend checks for that resource.

// ---------- Utilidades de DOM y formato ----------
// replaceChildren nativo escribe "null" si recibe null: se filtran los vacíos.
const _rc = Element.prototype.replaceChildren; Element.prototype.replaceChildren = function (...k) { return _rc.apply(this, k.flat().filter((x) => x !== null && x !== undefined && x !== false)); };
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const el = (tag, attrs = {}, ...kids) => { const n = document.createElement(tag); for (const [k, v] of Object.entries(attrs || {})) { if (k === 'class') n.className = v; else if (k === 'html') n.innerHTML = v; else if (k.startsWith('on') && typeof v === 'function') n.addEventListener(k.slice(2), v); else if (v !== null && v !== undefined && v !== false) n.setAttribute(k, v === true ? '' : v); } for (const c of kids.flat()) { if (c === null || c === undefined || c === false) continue; n.append(c.nodeType ? c : document.createTextNode(String(c))); } return n; };
const cop = (v) => v === null || v === undefined ? '—' : '$' + Math.round(v).toLocaleString('es-CO');
const num = (v, d = 1) => (Math.round(v * 10 ** d) / 10 ** d).toLocaleString('es-CO', {maximumFractionDigits: d});
const pct = (v) => v === null || v === undefined ? '—' : (Math.round(v * 10) / 10).toLocaleString('es-CO', {minimumFractionDigits: 1}) + ' %';
const MONTHS = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
const fmtDate = (s) => { if (!s) return '—'; const [y, m, d] = s.slice(0, 10).split('-').map(Number); return d ? `${d} ${MONTHS[m - 1]} ${y}` : s; };
const monthLabel = (ym) => { const [y, m] = ym.split('-').map(Number); return `${MONTHS[m - 1]} ${String(y).slice(2)}`; };
const median = (xs) => { if (!xs.length) return null; const s = xs.slice().sort((a, b) => a - b), h = s.length >> 1; return s.length % 2 ? s[h] : (s[h - 1] + s[h]) / 2; };
const countBy = (rows, f) => rows.reduce((m, r) => { const k = f(r); m[k] = (m[k] || 0) + 1; return m; }, {});
const today = () => new Date().toISOString().slice(0, 10);
const ICON = {
  grid:'<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/>',
  chart:'<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>', megaphone:'<path d="M3 10v4h3l7 4V6L6 10z"/><path d="M17 9a4 4 0 0 1 0 6"/>',
  inbox:'<path d="M3 13h5l1.5 3h5L16 13h5"/><path d="M5 5h14l2 8v6H3v-6z"/>', doc:'<path d="M6 3h9l4 4v14H6z"/><path d="M14 3v5h5M9 13h7M9 17h5"/>', clock:'<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  follow:'<path d="M4 12h12M12 6l6 6-6 6"/><path d="M20 4v16"/>', box:'<path d="M21 8 12 3 3 8v8l9 5 9-5z"/><path d="m3 8 9 5 9-5M12 13v8"/>',
  tag:'<path d="M3 12V4h8l10 10-8 8z"/><circle cx="7.5" cy="7.5" r="1.5"/>', lock:'<rect x="5" y="11" width="14" height="10" rx="1.5"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>',
  arrow:'<path d="M5 12h14M13 6l6 6-6 6"/>',
};
const icon = (name, size = 18) => { const s = el('span', {class:'ico', 'aria-hidden':'true'}); s.innerHTML = `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">${ICON[name] || ''}</svg>`; return s; };
const chip = (text, tone = '') => el('span', {class:`chip ${tone ? 'chip-' + tone : ''}`.trim()}, text);
const empty = (text) => el('p', {class:'muted small'}, text);
let toastT; const toast = (t, tone) => { const n = $('#toast'); if (!n) return; n.textContent = t; n.dataset.tone = tone || ''; n.hidden = false; clearTimeout(toastT); toastT = setTimeout(() => { n.hidden = true; }, 3600); };
function hydrateIcons(root = document) { $$('[data-ico]', root).forEach((n) => { if (!n.querySelector('.ico')) n.prepend(icon(n.dataset.ico, Number(n.dataset.size) || 18)); }); }
function table(headers, rows, {numeric = [], emptyText = 'Sin registros.'} = {}) {
  return [el('thead', {}, el('tr', {}, ...headers.map((h, i) => el('th', {class: numeric.includes(i) ? 'n' : ''}, h)))),
    el('tbody', {}, ...(rows.length ? rows : [el('tr', {}, el('td', {colspan: String(headers.length), class:'empty'}, emptyText))]))];
}

// ---------- Gráficos (HTML/SVG sin librerías) ----------
function bars(rows, {max, fmt = (v) => String(v), tone = 'steel'} = {}) {
  const m = max ?? Math.max(1, ...rows.map((r) => r.value));
  return el('div', {class:'bars'}, ...rows.map((r) => el('div', {class:'bar-row'}, el('span', {class:'bar-l'}, r.label), el('span', {class:'bar-t'}, el('i', {class:'tone-' + (r.tone || tone), style:`width:${Math.max(r.value ? 2 : 0, r.value / m * 100)}%`})), el('b', {class:'num bar-v'}, fmt(r.value)), r.note ? el('span', {class:'bar-n'}, r.note) : null)));
}
function seg(parts) {
  const total = parts.reduce((s, p) => s + p.value, 0) || 1;
  return el('div', {class:'segwrap'}, el('div', {class:'seg-bar', role:'img', 'aria-label': parts.map((p) => `${p.label}: ${p.value}`).join(', ')}, ...parts.filter((p) => p.value).map((p) => el('i', {class:'tone-' + p.tone, style:`width:${p.value / total * 100}%`, title:`${p.label}: ${p.value}`}))),
    el('div', {class:'seg-legend'}, ...parts.map((p) => el('span', {}, el('i', {class:'tone-' + p.tone}), `${p.label} `, el('b', {class:'num'}, String(p.value))))));
}
function columns(data, {fmt = (v) => String(v), h = 140} = {}) {
  const m = Math.max(1, ...data.map((d) => d.value));
  return el('div', {class:'cols-chart', style:`--h:${h}px`}, ...data.map((d) => el('div', {class:'col'}, el('span', {class:'col-v num'}, fmt(d.value)), el('i', {class:'tone-' + (d.tone || 'steel'), style:`height:${d.value / m * 100}%`}), el('span', {class:'col-l'}, d.label))));
}
function donut(val, goal, label) {
  const v = val ?? 0, r = 42, c = 2 * Math.PI * r, g = (goal ?? 0) / 100 * 360;
  const box = el('div', {class:'donut'}); box.innerHTML = `<svg viewBox="0 0 100 100" aria-hidden="true"><circle cx="50" cy="50" r="${r}" class="dn-track"/><circle cx="50" cy="50" r="${r}" class="dn-val" stroke-dasharray="${(Math.min(100, v) / 100 * c).toFixed(1)} ${c.toFixed(1)}" transform="rotate(-90 50 50)"/>${goal === null || goal === undefined ? '' : `<line x1="50" y1="2" x2="50" y2="14" class="dn-goal" transform="rotate(${g} 50 50)"/>`}</svg>`;
  box.append(el('div', {class:'dn-c'}, el('b', {class:'num'}, val === null ? '—' : pct(val)), el('span', {}, label)));
  return box;
}

// ---------- Indicadores: tarjeta común ----------
// k = {label, val, base, goal, unit:'pct'|'h', lower (menor es mejor), n, note}
const fmtK = (k, v) => v === null || v === undefined ? '—' : k.unit === 'h' ? `${num(v)} h` : pct(v);
function kTone(k) {
  if (k.val === null || k.val === undefined) return 'mute';
  const better = (a, b) => k.lower ? a <= b : a >= b;
  if (k.goal !== null && k.goal !== undefined && better(k.val, k.goal)) return 'ok';
  if (k.base !== null && k.base !== undefined) return better(k.val, k.base) ? 'warn' : 'bad';
  return 'steel';
}
const kStatus = (k) => ({mute:'Sin datos aún', ok:'Cumple la meta', warn:'Igual o mejor que la base', bad:'Peor que la línea base', steel:'Sin meta definida'})[kTone(k)];
function kpiCard(k) {
  // Rounded to one decimal (and -0 folded into 0) so the sign matches the number shown.
  const d = k.val === null || k.val === undefined || k.base === null || k.base === undefined ? null : (Math.round((k.val - k.base) * 10) / 10 || 0);
  const good = d === null ? null : k.lower ? d <= 0 : d >= 0;
  const bar = k.unit === 'pct' ? el('div', {class:'kpi-bar', 'aria-hidden':'true'}, el('i', {style:`width:${Math.min(100, k.val ?? 0)}%`}), k.base !== null && k.base !== undefined ? el('s', {style:`left:${Math.min(100, k.base)}%`, title:'Línea base'}) : null, k.goal !== null && k.goal !== undefined ? el('u', {style:`left:${Math.min(100, k.goal)}%`, title:'Meta'}) : null) : null;
  return el('div', {class:'kpi kpi-' + kTone(k)},
    el('span', {class:'kpi-l'}, k.label),
    el('div', {class:'kpi-v num'}, el('span', {class:'kpi-n'}, fmtK(k, k.val)), d === null ? null : el('span', {class:'kpi-d ' + (good ? 'up' : 'down')}, `${d >= 0 ? '+' : ''}${num(d)}${k.unit === 'h' ? ' h' : ' pts'}`)),
    bar,
    el('span', {class:'kpi-b'}, [k.base !== null && k.base !== undefined ? `Línea base ${fmtK(k, k.base)}` : null, k.goal !== null && k.goal !== undefined ? `meta ${fmtK(k, k.goal)}` : null, k.n !== undefined ? `n = ${k.n}` : null, k.note].filter(Boolean).join(' · ')));
}

// ---------- Acceso a la API ----------
// Resource -> rol_permiso section the backend checks to read it (mirror of permissions.py).
const READ_SECTION = {
  clientes:'bandeja', cotizaciones:'bandeja', ventas:'bandeja', interacciones:'bandeja', pqr:'bandeja', solicitudes:'bandeja', respuestas:'bandeja', consultas_chat:'bandeja', recordatorios:'bandeja', ventas_cruzadas:'bandeja',
  productos:'catalogo', inventario:'inventario_ajuste', campanas:'tablero_marketing', publicaciones:'tablero_marketing', metas:'reglas_metas', linea_base:'reglas_metas',
  v_tiempo_respuesta:'tablero_operativo', v_respuestas_automaticas:'tablero_operativo',
  v_tasa_cierre:'tablero_comercial', v_conversion_segmento:'tablero_comercial', v_recuperadas:'tablero_comercial', v_venta_cruzada:'tablero_comercial', v_ab_recordatorio:'tablero_comercial', v_kpis:'tablero_comercial',
  v_cotizaciones_origen:'tablero_marketing', v_roas_campana:'tablero_marketing',
};
const WRITE_LEVELS = new Set(['editar', 'admin']);
const S = {me:null, data:{}, images:{}};
const canRead = (res) => !!(S.me && S.me.permisos[READ_SECTION[res]]);
const canWrite = (section) => !!(S.me && WRITE_LEVELS.has(S.me.permisos[section]));
const has = (res) => Array.isArray(S.data[res]);
const D = (res) => S.data[res] || [];
const one = (res) => D(res)[0] || null;
const pathOf = (res) => res.startsWith('v_') ? `/api/views/${res}` : `/api/${res}`;
async function fetchAll(res) {
  const out = [], limit = 1000;
  for (let offset = 0; ; offset += limit) {
    const page = await CarsystemSession.api(`${pathOf(res)}?limit=${limit}&offset=${offset}`);
    out.push(...page); if (page.length < limit) return out;
  }
}
// ---------- Product images ----------
// Same source as the commercial portal: /api/catalogo, which exposes inventario.imagen to every
// role (staff who cannot read /api/inventario included). Empty or broken: the generic image.
const GENERIC_IMG = 'src/img/producto-generico.jpg';
async function loadImages() {
  try {
    const rows = await CarsystemSession.api('/api/catalogo');
    S.images = Object.fromEntries(rows.filter((r) => r.imagen).map((r) => [r.sku, r.imagen]));
  } catch (e) { if (e.status === 401) throw e; S.images = {}; console.warn('Imágenes del catálogo no disponibles; se usa la imagen genérica.', e); }
}
function photo(sku, name, small) {
  const src = S.images[sku];
  const box = el('div', {class:'ph' + (small ? ' ph-sm' : ''), role:'img', 'aria-label': `Imagen de ${name || sku}`});
  const img = el('img', {src: src || GENERIC_IMG, alt:'', loading:'lazy'});
  img.addEventListener('error', () => { if (!img.src.endsWith(GENERIC_IMG)) img.src = GENERIC_IMG; });
  box.append(img);
  if (!small && !src) box.append(el('span', {class:'tag'}, 'Imagen genérica'));
  return box;
}
// Product cell for tables: thumbnail, name and SKU line (plus optional extra nodes).
const productCell = (sku, name, sub, ...extra) => el('div', {class:'prod-cell'}, photo(sku, name, true), el('div', {}, el('b', {}, name), el('div', {class:'mono small muted'}, sub), ...extra));

// Loads every resource the role may read. A failure in one resource does not hide the rest.
async function loadData() {
  const names = Object.keys(READ_SECTION).filter(canRead), failed = [];
  await Promise.all([loadImages(), ...names.map(async (n) => {
    try { S.data[n] = await fetchAll(n); }
    catch (e) { if (e.status === 401) throw e; delete S.data[n]; failed.push(n); }
  })]);
  $('#load-error').replaceChildren(failed.length ? el('div', {class:'alert alert-bad', style:'margin-bottom:12px'}, `No se pudieron cargar: ${failed.join(', ')}. Pulse Actualizar para reintentar.`) : null);
}
async function reload(res) { S.data[res] = await fetchAll(res); }
async function patch(res, id, body) { return CarsystemSession.api(`/api/${res}/${encodeURIComponent(id)}`, {method:'PATCH', headers:{'Content-Type':'application/json'}, body: JSON.stringify(body)}); }
const apiError = (e) => e.status === 403 ? 'Su rol no tiene permiso para este cambio.' : e.status === 401 ? 'Su sesión expiró. Vuelva a ingresar.' : e.message || 'No se pudo guardar.';

// Lookups
const byId = (res, key) => Object.fromEntries(D(res).map((r) => [r[key], r]));
const client = (id) => byId('clientes', 'cliente_id')[id];
const product = (sku) => byId('productos', 'sku')[sku];
const clientName = (id) => id ? (client(id) || {}).nombre || id : 'Sin identificar';
const productName = (sku) => sku ? (product(sku) || {}).producto || sku : '—';
const baseline = (ind) => (D('v_kpis').find((r) => r.indicador === ind) || {}).linea_base ?? (D('linea_base').find((r) => r.indicador === ind) || {}).valor ?? null;
const goal = (ind) => (D('v_kpis').find((r) => r.indicador === ind) || {}).meta ?? (D('metas').find((r) => r.indicador === ind) || {}).meta ?? null;

// ---------- Navegación y permisos por vista ----------
const ADMIN_NAV = [
  {group:'Gerencia', items:[['resumen', 'Dashboard gerencial', 'grid', 'Indicadores comerciales frente a la línea base.'], ['indicadores', 'Indicadores de rendimiento', 'chart', 'Cumplimiento de metas, embudo y desempeño por canal.'], ['campanas', 'Medición de campañas', 'megaphone', 'Inversión, alcance, cotizaciones y ventas por campaña.']]},
  {group:'Comercial', items:[['bandeja', 'Bandeja de asesores', 'inbox', 'Solicitudes del MVP e interacciones registradas.'], ['cotizaciones', 'Gestión de cotizaciones', 'doc', 'Listado de cotizaciones con filtros por resultado.'], ['tiempos', 'Tiempos de respuesta', 'clock', 'Horas hasta la respuesta de cada cotización.'], ['seguimiento', 'Seguimiento comercial', 'follow', 'Cierres, motivos de pérdida, recordatorios y PQR.']]},
  {group:'Operación', items:[['inventario', 'Inventario', 'box', 'Existencias registradas frente al conteo físico.'], ['catalogo', 'Catálogo y precios', 'tag', 'Productos, compatibilidad y precio de lista.']]},
];
// Which rol_permiso section each view needs (any level).
const VIEW_SECTION = {resumen:'tablero_gerencial', indicadores:'tablero_comercial', campanas:'tablero_marketing', bandeja:'bandeja', cotizaciones:'bandeja', seguimiento:'bandeja', tiempos:'tablero_operativo', inventario:'inventario_ajuste', catalogo:'catalogo'};
const VIEW_META = Object.fromEntries(ADMIN_NAV.flatMap((g) => g.items.map(([id, t, ic, d]) => [id, {t, ic, d, g:g.group}])));
const UI = {allowed:null, page:null, src:'solicitudes', sel:null, draftDirty:false, qStatus:'Todas', qSearch:'', invQ:'', invLow:false, invSel:null, catQ:''};

function router(views, onChange) {
  const go = () => {
    const h = location.hash.slice(1).split('?')[0], v = views.includes(h) ? h : views[0];
    $$('section[data-view]').forEach((s) => { s.hidden = s.dataset.view !== v; });
    $$('[data-nav]').forEach((a) => { if (a.dataset.nav === v) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current'); });
    document.body.dataset.page = v; window.scrollTo(0, 0); onChange(v);
  };
  window.addEventListener('hashchange', go); go();
}
function buildNav(box) {
  box.replaceChildren(...ADMIN_NAV.map((g) => el('div', {class:'nav-group'}, el('div', {class:'nav-label'}, g.group), ...g.items.map(([id, t, ic]) => el('a', {href:'#' + id, 'data-nav':id, title:t}, icon(ic, 18), el('span', {class:'nav-t'}, t), el('span', {class:'nav-c num', 'data-count':id}))))));
}
function setTitle(v) { const m = VIEW_META[v]; if (!m) return; $$('.page-title').forEach((n) => { n.textContent = m.t; }); $$('.page-desc').forEach((n) => { n.textContent = m.d; }); $$('.page-group').forEach((n) => { n.textContent = m.g; }); document.title = `${m.t} · Carsystem Operaciones`; }
const lowStock = () => D('inventario').filter((r) => r.stock_minimo !== null && (r.stock_fisico ?? 0) <= r.stock_minimo);
function counts() {
  return {
    bandeja: has('solicitudes') || has('consultas_chat') ? D('solicitudes').filter((s) => s.estado === 'abierta').length + chatPending().length : null,
    seguimiento: has('pqr') ? D('pqr').filter((p) => p.estado === 'Abierta').length : null,
    inventario: has('inventario') ? lowStock().length : null,
  };
}
function renderCounts() { const c = counts(); $$('[data-count]').forEach((n) => { const v = c[n.dataset.count]; n.textContent = v ? String(v) : ''; n.dataset.tone = n.dataset.count === 'inventario' ? 'bad' : ''; }); }
function renderPulse() {
  const c = counts(), cell = (view, n, t, tone) => n === null || !UI.allowed.has(view) ? null : el('a', {href:'#' + view, class:tone}, el('b', {class:'num'}, String(n)), el('span', {}, t));
  $('#pulse').replaceChildren(
    cell('bandeja', c.bandeja, 'Solicitudes abiertas', 'steel'),
    cell('cotizaciones', has('cotizaciones') ? D('cotizaciones').length : null, 'Cotizaciones registradas', 'steel'),
    cell('seguimiento', c.seguimiento, 'PQR abiertas', c.seguimiento ? 'warn' : 'ok'),
    cell('inventario', c.inventario, 'Referencias a reponer', c.inventario ? 'bad' : 'ok'));
}
// Hide panels whose data the role cannot read (data-need="recurso").
function applyNeeds() { $$('[data-need]').forEach((p) => { p.hidden = !has(p.dataset.need); }); }

// ---------- KPI en vivo ----------
function liveKpis() {
  const resp = D('v_tiempo_respuesta').map((r) => r.horas_respuesta).filter((h) => h !== null);
  const tc = one('v_tasa_cierre'), co = one('v_cotizaciones_origen'), ra = one('v_respuestas_automaticas');
  const seg = Object.fromEntries(D('v_conversion_segmento').map((r) => [r.segmento, r.conversion]));
  let margin = null;
  if (has('ventas') && has('inventario')) {
    const cost = byId('inventario', 'sku'), rev = D('ventas').reduce((s, v) => s + v.valor_cop, 0), cogs = D('ventas').reduce((s, v) => s + v.cantidad * ((cost[v.sku] || {}).costo_promedio_cop || 0), 0);
    margin = rev ? (rev - cogs) / rev * 100 : null;
  }
  const quotes = D('cotizaciones');
  return {
    cierre: has('v_tasa_cierre') ? {label:'Tasa de cierre', unit:'pct', val: tc ? tc.valor_actual : null, base: tc ? tc.linea_base : null, goal: tc ? tc.meta : null, n: has('cotizaciones') ? quotes.length : undefined} : null,
    origen: has('v_cotizaciones_origen') ? {label:'Interacciones con campaña', unit:'pct', val: co ? co.valor_actual : null, base: co ? co.linea_base : null, goal: co ? co.meta : null} : null,
    auto: has('v_respuestas_automaticas') ? {label:'Respuestas automáticas', unit:'pct', val: ra ? ra.valor_actual : null, base: ra ? ra.linea_base : null, goal: ra ? ra.meta : null, n: has('respuestas') ? D('respuestas').length : undefined} : null,
    tiempo: has('v_tiempo_respuesta') ? {label:'Mediana de respuesta', unit:'h', lower:true, val: median(resp), base: baseline('tiempo_respuesta_mediana_h'), goal: goal('tiempo_respuesta_mediana_h'), n: resp.length} : null,
    margen: margin !== null ? {label:'Margen bruto', unit:'pct', val: margin, base: baseline('margen_bruto_pct'), goal: goal('margen_bruto_pct'), note:'ventas vs. costo promedio'} : null,
    taller: has('v_conversion_segmento') ? {label:'Conversión talleres', unit:'pct', val: seg.Taller ?? null, base: baseline('conversion_taller_pct'), goal: goal('conversion_taller_pct')} : null,
    particular: has('v_conversion_segmento') ? {label:'Conversión particulares', unit:'pct', val: seg.Particular ?? null, base: baseline('conversion_particular_pct'), goal: goal('conversion_particular_pct')} : null,
  };
}

// ---------- Dashboard gerencial ----------
function renderDashboard() {
  const K = liveKpis();
  $('#kpis').replaceChildren(...[K.cierre, K.tiempo, K.origen, K.auto, K.margen].filter(Boolean).map(kpiCard));
  if (has('ventas')) {
    const by = {}; D('ventas').forEach((v) => { const m = (v.fecha || '').slice(0, 7); if (m) by[m] = (by[m] || 0) + v.valor_cop; });
    const months = Object.keys(by).sort(), total = D('ventas').reduce((s, v) => s + v.valor_cop, 0);
    $('#dash-sales').replaceChildren(months.length ? columns(months.map((m) => ({label: monthLabel(m), value: by[m]})), {fmt: (v) => '$' + num(v / 1e6, 2) + ' M'}) : empty('Sin ventas registradas.'), el('p', {class:'note'}, `${D('ventas').length} ventas · ${cop(total)} en total.`));
  }
  if (has('v_conversion_segmento')) $('#dash-seg').replaceChildren(D('v_conversion_segmento').length ? bars(D('v_conversion_segmento').map((r) => ({label: r.segmento, value: r.conversion, note: goal(`conversion_${r.segmento.toLowerCase()}_pct`) !== null ? `meta ${pct(goal(`conversion_${r.segmento.toLowerCase()}_pct`))}` : null})), {max:100, fmt: pct}) : empty('Sin cotizaciones.'));
  if (has('cotizaciones')) $('#dash-status').replaceChildren(quoteResults());
  if (has('v_roas_campana')) $('#dash-roas').replaceChildren(D('v_roas_campana').length ? bars(D('v_roas_campana').map((r) => ({label: r.campana_id, value: r.roas, note: r.nombre, tone: r.roas >= 1 ? 'ok' : 'bad'})), {fmt: (v) => num(v, 2) + '×'}) : empty('No hay campañas con inversión.'), el('p', {class:'note'}, 'ROAS = ventas atribuidas / inversión en pauta. Menos de 1× no recupera la inversión.'));
  if (has('inventario')) {
    const low = lowStock().sort((a, b) => (a.stock_fisico ?? 0) / (a.stock_minimo || 1) - (b.stock_fisico ?? 0) / (b.stock_minimo || 1));
    $('#dash-stock').replaceChildren(...(low.length ? low.map((r) => el('div', {class:'stock-row'}, el('span', {}, el('b', {}, r.producto), el('small', {class:'mono'}, `${r.sku} · reposición ${r.tiempo_reposicion_dias ?? '—'} días`)), el('span', {class:'num stock-n'}, `${r.stock_fisico ?? 0} / ${r.stock_minimo}`), chip(r.stock_fisico ? 'Reponer' : 'Agotado', r.stock_fisico ? 'warn' : 'bad'))) : [empty('Todas las referencias están sobre el mínimo.')]));
  }
}
function quoteResults() {
  const q = D('cotizaciones'), won = q.filter((r) => r.estado === 'Ganada').length, lost = q.filter((r) => r.estado === 'Perdida');
  const reasons = countBy(lost, (r) => r.motivo_perdida || 'Sin motivo');
  return el('div', {style:'display:grid;gap:14px'}, seg([{label:'Ganadas', value:won, tone:'ok'}, {label:'Perdidas', value:lost.length, tone:'bad'}]),
    lost.length ? bars(Object.entries(reasons).sort((a, b) => b[1] - a[1]).map(([k, n]) => ({label:k, value:n, tone:'bad'}))) : null);
}

// ---------- Indicadores de rendimiento ----------
function renderIndicators() {
  const K = liveKpis();
  $('#ind-kpis').replaceChildren(...[K.cierre, K.taller, K.particular, K.auto].filter(Boolean).map((k) => el('div', {class:'ind'}, donut(k.val, k.goal, 'actual'), el('div', {}, el('b', {}, k.label), el('span', {class:'small muted'}, `Línea base ${fmtK(k, k.base)} · meta ${fmtK(k, k.goal)}`), chip(kStatus(k), kTone(k))))));
  if (has('cotizaciones')) {
    const q = D('cotizaciones'), inter = D('interacciones');
    const f = [has('interacciones') ? ['Interacciones', inter.length] : null, has('interacciones') ? ['Con cotización', inter.filter((i) => i.cotizacion_id).length] : null, ['Cotizaciones', q.length], ['Ganadas', q.filter((r) => r.estado === 'Ganada').length]].filter(Boolean);
    $('#ind-funnel').replaceChildren(el('div', {class:'funnel'}, ...f.map(([l, v], i) => el('div', {class:'fn', style:`--w:${f[0][1] ? Math.max(8, v / f[0][1] * 100) : 8}%`}, el('i', {class:'tone-' + (i === f.length - 1 ? 'ok' : i === 0 ? 'navy' : 'steel')}), el('span', {}, l), el('b', {class:'num'}, String(v))))));
    $('#ind-channel').replaceChildren(channelTable());
  }
  if (has('v_kpis')) {
    const live = {tasa_cierre_pct: K.cierre, conversion_taller_pct: K.taller, conversion_particular_pct: K.particular, cotizaciones_con_origen_pct: K.origen, respuestas_automaticas_pct: K.auto, tiempo_respuesta_mediana_h: K.tiempo, margen_bruto_pct: K.margen};
    $('#ind-base').replaceChildren(el('table', {class:'table'}, ...table(['Indicador', 'Línea base', 'Hoy', 'Meta'], D('v_kpis').map((r) => {
      const k = live[r.indicador], h = r.indicador.endsWith('_h');
      const f = (v) => v === null || v === undefined ? '—' : h ? `${num(v)} h` : r.indicador.endsWith('_pct') ? pct(v) : num(v, 2);
      return el('tr', {}, el('td', {}, el('div', {}, r.indicador.replace(/_/g, ' ')), el('div', {class:'small muted'}, r.descripcion || '')), el('td', {class:'n num'}, f(r.linea_base)), el('td', {class:'n num'}, k ? f(k.val) : '—'), el('td', {class:'n num'}, f(r.meta)));
    }), {numeric:[1, 2, 3]})), el('p', {class:'note'}, 'Línea base: julio a septiembre de 2026. Metas en la tabla metas; las edita gerencia.'));
  }
  if (has('v_recuperadas')) {
    const r = one('v_recuperadas'), vc = one('v_venta_cruzada'), ab = D('v_ab_recordatorio');
    $('#ind-mvp').replaceChildren(el('div', {class:'g g-3'},
      kpiCard({label:'Recuperadas tras recordatorio', unit:'pct', val: r ? r.valor_actual : null, base: r ? r.linea_base : null, n: has('recordatorios') ? D('recordatorios').length : undefined}),
      has('v_venta_cruzada') ? kpiCard({label:'Venta cruzada aceptada', unit:'pct', val: vc ? vc.valor_actual : null, base: vc ? vc.linea_base : null, n: has('ventas_cruzadas') ? D('ventas_cruzadas').length : undefined}) : null,
      el('div', {}, el('b', {}, 'A/B del recordatorio'), ab.length ? bars(ab.map((x) => ({label:`Variante ${x.variante}`, value:x.conversion})), {max:100, fmt:pct}) : empty('Sin recordatorios registrados.'))));
  }
}
function channelTable() {
  const by = {}; D('cotizaciones').forEach((q) => { (by[q.canal] = by[q.canal] || []).push(q); });
  const rows = Object.entries(by).sort((a, b) => b[1].length - a[1].length).map(([c, qs]) => { const won = qs.filter((q) => q.estado === 'Ganada').length, hs = qs.map((q) => q.horas_respuesta).filter((h) => h !== null);
    return el('tr', {}, el('td', {}, c), el('td', {class:'n num'}, String(qs.length)), el('td', {class:'n num'}, String(won)), el('td', {class:'n num'}, pct(won / qs.length * 100)), el('td', {class:'n num'}, hs.length ? `${num(median(hs))} h` : '—')); });
  return el('table', {class:'table'}, ...table(['Canal', 'Cotizaciones', 'Ganadas', 'Conversión', 'Mediana respuesta'], rows, {numeric:[1, 2, 3, 4]}));
}

// ---------- Campañas ----------
function renderCampaigns() {
  if (has('v_cotizaciones_origen')) { const co = one('v_cotizaciones_origen'); $('#camp-attr').replaceChildren(kpiCard({label:'Interacciones con código de campaña', unit:'pct', val: co ? co.valor_actual : null, base: co ? co.linea_base : null, goal: co ? co.meta : null}), el('p', {class:'note'}, 'Porcentaje de interacciones registradas con campana_id. La meta es que toda solicitud llegue con su origen.')); }
  if (!has('campanas')) return;
  const roas = Object.fromEntries(D('v_roas_campana').map((r) => [r.campana_id, r.roas]));
  const camps = D('campanas');
  $('#camp-chart').replaceChildren(camps.length ? bars(camps.map((c) => ({label:c.campana_id, value:c.cotizaciones_con_origen || 0, note:c.nombre}))) : empty('Sin campañas.'));
  $('#camp-table').replaceChildren(...table(['Código', 'Campaña', 'Canal', 'Periodo', 'Inversión', 'Alcance', 'Clics', 'Mensajes', 'Cotizaciones', 'Ventas', 'Valor ventas', 'ROAS'],
    camps.map((c) => el('tr', {}, el('td', {class:'mono'}, c.campana_id), el('td', {}, el('b', {}, c.nombre), el('div', {class:'small muted'}, c.objetivo_declarado || '')), el('td', {}, c.canal || '—'), el('td', {class:'small'}, `${fmtDate(c.fecha_inicio)} – ${fmtDate(c.fecha_fin)}`),
      el('td', {class:'n num'}, c.inversion_cop ? cop(c.inversion_cop) : '—'), el('td', {class:'n num'}, (c.alcance ?? 0).toLocaleString('es-CO')), el('td', {class:'n num'}, String(c.clics ?? '—')), el('td', {class:'n num'}, String(c.mensajes_recibidos_plataforma ?? '—')),
      el('td', {class:'n num'}, String(c.cotizaciones_con_origen ?? '—')), el('td', {class:'n num'}, String(c.ventas_con_origen ?? '—')), el('td', {class:'n num'}, c.valor_ventas_con_origen_cop ? cop(c.valor_ventas_con_origen_cop) : '—'), el('td', {class:'n num'}, roas[c.campana_id] !== undefined ? `${num(roas[c.campana_id], 2)}×` : '—'))),
    {numeric:[4, 5, 6, 7, 8, 9, 10, 11]}));
  if (has('publicaciones')) $('#camp-posts').replaceChildren(...table(['Post', 'Fecha', 'Red', 'Formato', 'Tema', 'Campaña', 'Pagada', 'Alcance', 'Interacciones', 'Clics', 'Mensajes'],
    D('publicaciones').slice().sort((a, b) => (b.fecha || '').localeCompare(a.fecha || '')).map((p) => el('tr', {title: p.texto || ''}, el('td', {class:'mono'}, p.post_id), el('td', {class:'small'}, fmtDate(p.fecha)), el('td', {}, p.red || '—'), el('td', {}, p.formato || '—'), el('td', {}, p.tema || '—'), el('td', {class:'mono'}, p.campana_id || '—'), el('td', {}, p.pagada || '—'),
      el('td', {class:'n num'}, (p.alcance ?? 0).toLocaleString('es-CO')), el('td', {class:'n num'}, String(p.interacciones ?? '—')), el('td', {class:'n num'}, String(p.clics_enlace ?? '—')), el('td', {class:'n num'}, String(p.mensajes_directos ?? '—')))),
    {numeric:[7, 8, 9, 10]}));
}

// ---------- Bandeja de asesores ----------
const SOL_ESTADOS = ['abierta', 'cotizada', 'ganada', 'perdida'];
const SOL_TONE = {abierta:'navy', cotizada:'steel', ganada:'ok', perdida:'bad'};
const sortedSolicitudes = () => D('solicitudes').slice().sort((a, b) => SOL_ESTADOS.indexOf(a.estado) - SOL_ESTADOS.indexOf(b.estado) || (b.fecha_hora || '').localeCompare(a.fecha_hora || ''));
const sortedInteracciones = () => D('interacciones').slice().sort((a, b) => `${b.fecha} ${b.hora_entrada}`.localeCompare(`${a.fecha} ${a.hora_entrada}`));
function renderInbox() {
  const sources = [['solicitudes', 'Solicitudes'], ...(has('consultas_chat') ? [['consultas_chat', 'Chat web']] : []), ['interacciones', 'Interacciones']];
  $('#inbox-filters').replaceChildren(...sources.map(([k, t]) => el('button', {type:'button', class:'pill', 'aria-pressed': String(UI.src === k), onclick: () => { UI.src = k; UI.sel = null; renderInbox(); renderDetail(); }}, t, el('small', {class:'num'}, String(D(k).length)))));
  const box = $('#inbox');
  if (UI.src === 'consultas_chat') { renderChatInbox(box); return; }
  if (UI.src === 'solicitudes') {
    const list = sortedSolicitudes();
    $('#inbox-count').textContent = `${list.filter((s) => s.estado === 'abierta').length} abiertas`;
    box.replaceChildren(...(list.length ? list.map((s) => el('li', {}, el('button', {type:'button', 'aria-current': String(UI.sel === s.solicitud_id), onclick: () => { UI.sel = s.solicitud_id; renderInbox(); renderDetail(); }},
      el('div', {class:'row1'}, el('span', {class:'who'}, s.cliente_nombre), el('span', {class:'when'}, (s.fecha_hora || '').slice(0, 16))),
      el('div', {class:'snip'}, `${s.cantidad} × ${productName(s.sku)} (${s.sku})`),
      el('div', {class:'row3'}, chip(s.canal, 'mute'), chip(s.estado, SOL_TONE[s.estado]), s.pedido ? chip(s.pedido, 'navy') : null, s.codigo_campana ? chip(s.codigo_campana, 'steel') : null))))
      : [el('li', {class:'empty'}, 'Aún no hay solicitudes. Las del portal comercial llegan aquí.')]));
  } else {
    const list = sortedInteracciones();
    $('#inbox-count').textContent = `${list.length} registradas`;
    box.replaceChildren(...(list.length ? list.map((i) => el('li', {}, el('button', {type:'button', 'aria-current': String(UI.sel === i.interaccion_id), onclick: () => { UI.sel = i.interaccion_id; renderInbox(); renderDetail(); }},
      el('div', {class:'row1'}, el('span', {class:'who'}, clientName(i.cliente_id)), el('span', {class:'when'}, `${fmtDate(i.fecha)} ${i.hora_entrada || ''}`)),
      el('div', {class:'snip'}, `${i.motivo || '—'}${i.sku_consultado ? ' · ' + i.sku_consultado : ''}`),
      el('div', {class:'row3'}, chip(i.canal || '—', 'mute'), i.resultado ? chip(i.resultado, 'steel') : null, i.campana_id ? chip(i.campana_id, 'navy') : null))))
      : [el('li', {class:'empty'}, 'Sin interacciones registradas.')]));
  }
}
// ---------- Chat web: Gemini propone, el asesor aprueba (control 8) ----------
// Questions from the commercial portal's chat (table consultas_chat, read-only in the generic
// API). The customer only sees what the advisor sends through POST /api/chat/consultas/<id>/revision.
const CHAT_TONE = {pendiente:'navy', aprobada:'ok', editada:'steel', rechazada:'warn'};
const CHAT_LABEL = {aprobada:'Aprobada sin cambios', editada:'Aprobada con cambios', rechazada:'Sugerencia descartada'};
const chatPending = () => D('consultas_chat').filter((c) => c.estado === 'pendiente');
const chatWho = (c) => c.nombre || 'Visitante web';
const chatSources = (c) => { try { return JSON.parse(c.fuentes || '[]'); } catch (e) { return []; } };
const sortedChats = () => D('consultas_chat').slice().sort((a, b) => (a.estado === 'pendiente' ? 0 : 1) - (b.estado === 'pendiente' ? 0 : 1) || b.consulta_id - a.consulta_id);
const draftChip = (c) => c.estado !== 'pendiente' ? null : !c.borrador_generado_en ? chip('Generando sugerencia…', 'mute') : c.borrador ? chip('Sugerencia IA', 'steel') : chip('Sin sugerencia', 'warn');
function renderChatInbox(box) {
  const list = sortedChats();
  $('#inbox-count').textContent = `${chatPending().length} pendientes`;
  box.replaceChildren(...(list.length ? list.map((c) => el('li', {}, el('button', {type:'button', 'aria-current': String(UI.sel === c.consulta_id), onclick: () => { UI.sel = c.consulta_id; UI.draftDirty = false; renderInbox(); renderDetail(); }},
    el('div', {class:'row1'}, el('span', {class:'who'}, chatWho(c)), el('span', {class:'when'}, (c.creada_en || '').slice(0, 16))),
    el('div', {class:'snip'}, c.pregunta),
    el('div', {class:'row3'}, chip(c.estado, CHAT_TONE[c.estado]), draftChip(c), c.estado === 'pendiente' && c.requiere_asesor ? chip('Revisar con cuidado', 'warn') : null))))
    : [el('li', {class:'empty'}, 'Aún no hay preguntas del chat del portal comercial.')]));
}
function renderChatDetail(box) {
  const c = D('consultas_chat').find((x) => x.consulta_id === UI.sel);
  if (!c) { box.replaceChildren(el('div', {class:'card empty'}, D('consultas_chat').length ? 'Elija una pregunta del chat.' : 'Las preguntas del chat del portal comercial aparecerán aquí.')); return; }
  // The earlier questions of the same conversation give the advisor context.
  const convo = D('consultas_chat').filter((x) => x.conversacion === c.conversacion && x.consulta_id <= c.consulta_id).sort((a, b) => a.consulta_id - b.consulta_id);
  const head = el('div', {class:'card d-head'},
    el('div', {class:'d-top'}, el('div', {}, el('span', {class:'mono muted'}, `Consulta ${c.consulta_id}`), el('h2', {}, chatWho(c)), el('div', {class:'muted small'}, `Chat web · ${(c.creada_en || '').slice(0, 16)}${c.usuario_id ? ' · cliente con sesión' : ''}`)),
      el('div', {class:'row-btns'}, chip(c.estado, CHAT_TONE[c.estado]), draftChip(c))));
  const thread = el('div', {class:'card thread'}, el('h3', {}, 'Conversación'), ...convo.flatMap((x) => [el('div', {class:'msg in'}, x.pregunta), x.respuesta_final ? el('div', {class:'msg out'}, x.respuesta_final) : null]));
  let tail;
  if (c.estado !== 'pendiente') {
    const who = Number(c.revisada_por) === Number(S.me.usuario_id) ? 'Usted' : `Usuario ${c.revisada_por}`;
    tail = el('div', {class:'card form-card'}, el('h3', {}, 'Revisión'), ficha([['Resultado', CHAT_LABEL[c.estado]], ['Revisada', (c.revisada_en || '').slice(0, 16)], ['Por', who], ['Fuentes', chatSources(c).join(', ')]]),
      c.estado !== 'aprobada' && c.borrador ? el('div', {class:'small muted'}, el('b', {}, 'Sugerencia original de Gemini: '), c.borrador) : null);
  } else if (canWrite('bandeja')) {
    tail = chatReviewForm(c);
  } else {
    tail = el('div', {class:'card form-card'}, el('h3', {}, 'Sugerencia de Gemini'), c.borrador ? el('p', {}, c.borrador) : empty('Sin sugerencia.'), el('div', {class:'alert alert-steel'}, 'Su rol solo puede consultar la bandeja.'));
  }
  box.replaceChildren(head, thread, tail);
}
function chatReviewForm(c) {
  const draft = (c.borrador || '').trim();
  let own = !draft;  // own = the advisor writes the reply instead of approving the draft
  const ta = el('textarea', {class:'inp draft-in', id:'chat-draft', maxlength:'2000', rows:'6', 'aria-label':'Respuesta para el cliente', placeholder:'Escriba la respuesta para el cliente'});
  ta.value = draft;
  const primary = el('button', {class:'btn btn-primary', type:'submit'});
  const discard = el('button', {class:'btn btn-ghost', type:'button', onclick: () => { own = true; ta.value = ''; UI.draftDirty = true; sync(); ta.focus(); }}, 'Descartar sugerencia');
  const sync = () => { const t = ta.value.trim(); primary.textContent = own ? 'Enviar mi respuesta' : t === draft ? 'Aprobar y enviar' : 'Enviar con mis cambios'; primary.disabled = !t; discard.hidden = own; };
  ta.addEventListener('input', () => { UI.draftDirty = true; sync(); });
  sync();
  const alerts = [
    !c.borrador_generado_en ? el('div', {class:'alert alert-steel'}, 'Gemini está preparando una sugerencia: aparecerá aquí en unos segundos. También puede escribir la respuesta usted.')
      : !draft ? el('div', {class:'alert alert-warn'}, `Gemini no dejó sugerencia${c.motivo_ia ? ` (${c.motivo_ia})` : ''}. Escriba la respuesta.`) : null,
    draft && c.requiere_asesor ? el('div', {class:'alert alert-warn'}, `Gemini marcó este caso para revisarlo con cuidado${c.motivo_ia ? `: ${c.motivo_ia}` : ' (queja, reclamo o tema que siempre pasa a un asesor)'}.`) : null];
  const src = chatSources(c);
  return el('form', {class:'card form-card', onsubmit: async (e) => {
    e.preventDefault();
    const t = ta.value.trim(); if (!t) return;
    primary.disabled = true;
    try {
      const r = await CarsystemSession.api(`/api/chat/consultas/${c.consulta_id}/revision`, {method:'POST', headers:{'Content-Type':'application/json'}, body: JSON.stringify({accion: own ? 'rechazar' : 'aprobar', respuesta: t})});
      UI.draftDirty = false; await reload('consultas_chat'); toast(`Consulta ${c.consulta_id}: ${CHAT_LABEL[r.estado].toLowerCase()}. El cliente ya la ve.`, 'ok'); renderAllAdmin();
    } catch (ex) {
      if (ex.status === 409) { UI.draftDirty = false; await reload('consultas_chat'); renderAllAdmin(); toast('Otro asesor ya respondió esta pregunta.', 'bad'); return; }
      toast(apiError(ex), 'bad'); primary.disabled = false;
    }
  }},
    el('h3', {}, own && !draft ? 'Respuesta para el cliente' : 'Respuesta propuesta por Gemini'), ...alerts.filter(Boolean),
    src.length ? el('div', {class:'row-btns'}, el('span', {class:'small muted'}, 'Fuentes de la base de conocimiento:'), ...src.map((f) => chip(f, 'mute'))) : null,
    ta, el('div', {class:'row-btns'}, primary, discard, el('span', {class:'muted small'}, 'El cliente solo ve lo que usted envíe. Queda en la auditoría con su usuario.')));
}
// Every 20 s: new questions and drafts that finished. Leaves the detail alone while the advisor is typing.
async function refreshChats() {
  if (document.hidden || !$('#inbox')) return;
  const key = (x) => x ? `${x.estado}|${x.borrador_generado_en}` : '';
  const before = key(D('consultas_chat').find((x) => x.consulta_id === UI.sel));
  try { await reload('consultas_chat'); } catch (e) { if (e.status === 401) handleFatal(e); return; }
  renderCounts(); renderInbox();
  if (UI.src === 'consultas_chat' && !UI.draftDirty && key(D('consultas_chat').find((x) => x.consulta_id === UI.sel)) !== before) renderDetail();
}
const ficha = (pairs) => el('dl', {class:'ficha'}, ...pairs.map(([t, v]) => el('div', {}, el('dt', {}, t), el('dd', {}, v === null || v === undefined || v === '' ? '—' : v))));
function renderDetail() {
  const box = $('#detail');
  if (UI.src === 'consultas_chat') { renderChatDetail(box); return; }
  if (UI.src === 'solicitudes') {
    const s = D('solicitudes').find((x) => x.solicitud_id === UI.sel);
    if (!s) { box.replaceChildren(el('div', {class:'card empty'}, D('solicitudes').length ? 'Elija una solicitud de la bandeja.' : 'Las solicitudes nuevas del portal comercial aparecerán aquí.')); return; }
    const p = product(s.sku), inv = byId('inventario', 'sku')[s.sku], resp = D('respuestas').filter((r) => r.solicitud_id === s.solicitud_id);
    const head = el('div', {class:'card d-head'},
      el('div', {class:'d-top'}, el('div', {}, el('span', {class:'mono muted'}, `Solicitud ${s.solicitud_id}`), el('h2', {}, s.cliente_nombre), el('div', {class:'muted small'}, `${s.canal} · ${s.fecha_hora || ''}`)), el('div', {class:'row-btns'}, chip(s.estado, SOL_TONE[s.estado]), s.codigo_campana ? chip(`Origen: ${s.codigo_campana}`, 'steel') : chip('Sin código de campaña', 'mute'))),
      ficha([['Tipo de cliente', s.tipo_cliente], ['Contacto', s.contacto], ['Vehículo', s.vehiculo], ['Pedido web', s.pedido], ['Cuenta', s.usuario_id ? 'Cliente con cuenta en el portal' : 'Sin cuenta'], ['Referencia', `${s.sku} · ${productName(s.sku)}`], ['Cantidad', String(s.cantidad)], ['Precio de lista', p ? cop(p.precio_cop * s.cantidad) : null], ['Existencias', inv ? `${inv.stock_fisico ?? 0} (mínimo ${inv.stock_minimo ?? '—'})` : null], ['Ley 1581', s.acepta_ley1581 ? 'Autorizado' : 'Sin autorización'], ['Motivo', s.motivo]]));
    const alerts = [!s.acepta_ley1581 ? el('div', {class:'alert alert-warn'}, 'Sin autorización de tratamiento de datos (Ley 1581): no continuar hasta obtenerla.') : null,
      inv && inv.stock_minimo !== null && (inv.stock_fisico ?? 0) < s.cantidad ? el('div', {class:'alert alert-bad'}, `Solo hay ${inv.stock_fisico ?? 0} unidades en el conteo físico. Reposición en ${inv.tiempo_reposicion_dias ?? '—'} días.`) : null];
    const answers = el('div', {class:'card thread'}, el('h3', {}, 'Respuestas'), ...(resp.length ? resp.map((r) => el('div', {class:'msg out'}, `${r.tipo === 'automatica' ? 'Automática' : 'Asesor'} · ${r.enviada_en || ''}${r.precio_calculado !== null ? ` · ${cop(r.precio_calculado)}` : ''}${r.vigencia_hasta ? ` · vigente hasta ${fmtDate(r.vigencia_hasta)}` : ''}${r.segundos_respuesta !== null ? ` · ${r.segundos_respuesta} s` : ''}`)) : [empty('Sin respuestas registradas.')]));
    box.replaceChildren(head, ...alerts, answers, ...(canWrite('bandeja') ? [['abierta', 'cotizada'].includes(s.estado) ? quoteForm(s, p) : null, statusForm(s)] : [el('div', {class:'alert alert-steel'}, 'Su rol solo puede consultar la bandeja.')]));
    return;
  }
  const i = D('interacciones').find((x) => x.interaccion_id === UI.sel);
  if (!i) { box.replaceChildren(el('div', {class:'card empty'}, 'Elija una interacción de la lista.')); return; }
  const c = client(i.cliente_id), q = D('cotizaciones').find((x) => x.cotizacion_id === i.cotizacion_id);
  box.replaceChildren(el('div', {class:'card d-head'},
    el('div', {class:'d-top'}, el('div', {}, el('span', {class:'mono muted'}, i.interaccion_id), el('h2', {}, clientName(i.cliente_id)), el('div', {class:'muted small'}, `${i.motivo || '—'} · ${i.canal || '—'} · ${fmtDate(i.fecha)} ${i.hora_entrada || ''}`)), el('div', {class:'row-btns'}, i.resultado ? chip(i.resultado, 'steel') : null, chip(i.campana_id ? `Origen: ${i.campana_id}` : `Origen: ${i.origen_contacto || 'No registrado'}`, i.campana_id ? 'steel' : 'mute'))),
    ficha([['Segmento', c ? c.segmento : 'Por identificar'], ['Vehículo o especialidad', c ? c.vehiculo_o_especialidad : null], ['Zona', c ? [c.ciudad, c.zona].filter(Boolean).join(' · ') : null], ['Pago', c ? c.condicion_pago : null], ['Datos personales', c ? c.autoriza_tratamiento_datos : null], ['Asesor', i.asesor_id],
      ['Referencia consultada', i.sku_consultado ? `${i.sku_consultado} · ${productName(i.sku_consultado)}` : null], ['Primera respuesta', i.minutos_primera_respuesta !== null ? `${i.minutos_primera_respuesta} min` : null], ['Envío de precio', i.minutos_envio_precio !== null ? `${i.minutos_envio_precio} min` : null],
      ['Cotización', q ? `${q.cotizacion_id} · ${q.estado}${q.motivo_perdida ? ' · ' + q.motivo_perdida : ''}` : i.cotizacion_id]])),
    el('div', {class:'alert alert-steel'}, 'Interacción histórica (solo lectura).'));
}
// Seconds since the request arrived (fecha_hora is UTC, from SQLite datetime('now')).
const secondsSince = (ts) => { const t = Date.parse(String(ts || '').replace(' ', 'T') + 'Z'); return Number.isNaN(t) ? null : Math.max(0, Math.round((Date.now() - t) / 1000)); };
const addDays = (n) => { const d = new Date(); d.setDate(d.getDate() + n); return d.toISOString().slice(0, 10); };
function quoteForm(s, p) {
  const price = el('input', {class:'inp', id:'q-precio', type:'number', min:'0', step:'100', required:true, value: p ? String(p.precio_cop * s.cantidad) : ''});
  const until = el('input', {class:'inp', id:'q-vigencia', type:'date', required:true, value: addDays(3), min: today()});
  const btn = el('button', {class:'btn btn-primary', type:'submit'}, 'Enviar precio');
  return el('form', {class:'card form-card', onsubmit: async (e) => {
    e.preventDefault();
    const v = Number(price.value);
    if (!Number.isInteger(v) || v < 0) { toast('El precio debe ser un entero mayor o igual a cero.', 'bad'); price.focus(); return; }
    btn.disabled = true;
    try {
      await CarsystemSession.api('/api/respuestas', {method:'POST', headers:{'Content-Type':'application/json'},
        body: JSON.stringify({solicitud_id: s.solicitud_id, tipo:'asesor', precio_calculado: v, vigencia_hasta: until.value, segundos_respuesta: secondsSince(s.fecha_hora)})});
      if (s.estado === 'abierta') await patch('solicitudes', s.solicitud_id, {estado:'cotizada'});
      await Promise.all([reload('respuestas'), reload('solicitudes')]);
      toast(`Precio de la solicitud ${s.solicitud_id} enviado: ${cop(v)}.`, 'ok'); renderAllAdmin();
    } catch (ex) { toast(apiError(ex), 'bad'); btn.disabled = false; }
  }}, el('h3', {}, 'Cotizar'), el('div', {class:'quote-grid'}, el('label', {class:'f', for:'q-precio'}, `Precio total (${s.cantidad} u.)`, price), el('label', {class:'f', for:'q-vigencia'}, 'Vigente hasta', until)),
    el('div', {class:'row-btns'}, btn, el('span', {class:'muted small'}, s.usuario_id ? 'El cliente lo ve en Seguimiento, en el portal.' : `Envíelo también a ${s.contacto || 'su contacto'}.`)));
}
function statusForm(s) {
  const estado = el('select', {class:'inp', id:'s-estado'}, ...SOL_ESTADOS.map((e) => el('option', {value:e, selected: e === s.estado}, e)));
  const motivo = el('input', {class:'inp', id:'s-motivo', value: s.motivo || '', placeholder:'Obligatorio si se perdió', maxlength:'200'});
  const btn = el('button', {class:'btn btn-primary', type:'submit'}, 'Guardar');
  return el('form', {class:'card form-card', onsubmit: async (e) => {
    e.preventDefault();
    const body = {estado: estado.value, motivo: motivo.value.trim() || null};
    if (body.estado === 'perdida' && !body.motivo) { toast('El motivo es obligatorio al marcar una solicitud perdida.', 'bad'); motivo.focus(); return; }
    btn.disabled = true;
    try { await patch('solicitudes', s.solicitud_id, body); await reload('solicitudes'); toast(`Solicitud ${s.solicitud_id}: ${body.estado}.`, 'ok'); renderAllAdmin(); }
    catch (ex) { toast(apiError(ex), 'bad'); btn.disabled = false; }
  }}, el('h3', {}, 'Estado de la solicitud'), el('div', {class:'quote-grid'}, el('label', {class:'f', for:'s-estado'}, 'Estado', estado), el('label', {class:'f', for:'s-motivo'}, 'Motivo', motivo)), el('div', {class:'row-btns'}, btn, el('span', {class:'muted small'}, 'El cambio queda en la auditoría con su usuario.')));
}

// ---------- Gestión de cotizaciones ----------
function renderQuotes() {
  const sts = ['Todas', 'Ganada', 'Perdida'];
  $('#quotes-filters').replaceChildren(...sts.map((s) => el('button', {type:'button', class:'pill', 'aria-pressed': String(UI.qStatus === s), onclick: () => { UI.qStatus = s; renderQuotes(); }}, s, el('small', {class:'num'}, String(qFilter(s, '').length)))));
  const list = qFilter(UI.qStatus, UI.qSearch), sales = byId('ventas', 'cotizacion_id');
  const value = (q) => sales[q.cotizacion_id] ? sales[q.cotizacion_id].valor_cop : product(q.sku) ? product(q.sku).precio_cop * q.cantidad : null;
  $('#quotes-table').replaceChildren(...table(['Cotización', 'Fecha', 'Cliente', 'Canal', 'Referencia', 'Cant.', 'Valor', 'Respuesta', 'Resultado'],
    list.map((q) => { const c = client(q.cliente_id);
      return el('tr', {}, el('td', {class:'mono'}, q.cotizacion_id), el('td', {class:'small'}, fmtDate(q.fecha)), el('td', {}, el('b', {}, clientName(q.cliente_id)), el('div', {class:'small muted'}, c ? c.segmento : '')), el('td', {}, q.canal),
        el('td', {}, el('span', {class:'mono'}, q.sku), el('div', {class:'small muted'}, productName(q.sku))), el('td', {class:'n num'}, String(q.cantidad)), el('td', {class:'n num'}, cop(value(q))),
        el('td', {}, q.horas_respuesta === null ? '—' : chip(`${num(q.horas_respuesta)} h`, q.horas_respuesta <= 1 ? 'ok' : q.horas_respuesta <= 4 ? 'warn' : 'bad')),
        el('td', {}, chip(q.estado, q.estado === 'Ganada' ? 'ok' : 'bad'), q.motivo_perdida ? el('div', {class:'small muted'}, q.motivo_perdida) : null)); }),
    {numeric:[5, 6], emptyText:'Sin resultados para ese filtro.'}));
  const won = list.filter((q) => q.estado === 'Ganada').reduce((s, q) => s + (sales[q.cotizacion_id] ? sales[q.cotizacion_id].valor_cop : 0), 0);
  $('#quotes-sum').replaceChildren(el('span', {}, `${list.length} cotizaciones`), has('ventas') ? el('span', {}, ' · Vendido ', el('b', {class:'num'}, cop(won))) : null);
}
function qFilter(s, q) {
  q = (q || '').toLowerCase();
  return D('cotizaciones').filter((r) => (s === 'Todas' || r.estado === s) && (!q || `${r.cotizacion_id} ${clientName(r.cliente_id)} ${r.canal} ${r.sku} ${productName(r.sku)} ${r.motivo_perdida || ''}`.toLowerCase().includes(q))).sort((a, b) => (b.fecha || '').localeCompare(a.fecha || ''));
}

// ---------- Tiempos de respuesta ----------
function renderTimes() {
  const rows = D('v_tiempo_respuesta').filter((r) => r.horas_respuesta !== null), hs = rows.map((r) => r.horas_respuesta), K = liveKpis();
  const fast = hs.filter((h) => h <= 1).length;
  $('#sla-stats').replaceChildren(K.tiempo ? kpiCard(K.tiempo) : null, kpiCard({label:'Respondidas en 1 hora o menos', unit:'pct', val: hs.length ? fast / hs.length * 100 : null, n: hs.length}), K.auto ? kpiCard(K.auto) : null,
    el('p', {class:'note'}, 'En el histórico, responder en una hora o menos se asocia con un cierre mucho mayor que responder después de 8 horas.'));
  const b = [['≤ 1 h', (h) => h <= 1, 'ok'], ['1–4 h', (h) => h > 1 && h <= 4, 'warn'], ['4–8 h', (h) => h > 4 && h <= 8, 'bad'], ['8–24 h', (h) => h > 8 && h <= 24, 'bad'], ['> 24 h', (h) => h > 24, 'bad']];
  $('#sla-hist').replaceChildren(hs.length ? columns(b.map(([l, f, t]) => ({label:l, value: hs.filter(f).length, tone:t}))) : empty('Sin tiempos registrados.'), el('p', {class:'note'}, 'Horas desde la solicitud hasta la respuesta con precio (cotizaciones).'));
  if (has('cotizaciones')) $('#sla-channel').replaceChildren(channelTable());
  const by = {}; rows.forEach((r) => { const m = (r.fecha || '').slice(0, 7); if (m) (by[m] = by[m] || []).push(r.horas_respuesta); });
  const months = Object.keys(by).sort(), target = goal('tiempo_respuesta_mediana_h');
  $('#sla-month').replaceChildren(months.length ? columns(months.map((m) => { const md = median(by[m]); return {label: `${monthLabel(m)} (${by[m].length})`, value: md, tone: target !== null && md <= target ? 'ok' : 'steel'}; }), {fmt: (v) => `${num(v)} h`}) : empty('Sin datos.'));
}

// ---------- Seguimiento comercial ----------
function renderFollow() {
  const rec = D('recordatorios').slice().sort((a, b) => (b.enviado_en || '').localeCompare(a.enviado_en || ''));
  const sol = byId('solicitudes', 'solicitud_id');
  $('#follow-list').replaceChildren(rec.length ? el('table', {class:'table'}, ...table(['Solicitud', 'Cliente', 'Variante', 'Enviado', 'Resultado'], rec.map((r) => el('tr', {}, el('td', {class:'mono'}, String(r.solicitud_id)), el('td', {}, sol[r.solicitud_id] ? sol[r.solicitud_id].cliente_nombre : '—'), el('td', {}, chip(r.variante, 'steel')), el('td', {class:'small'}, r.enviado_en || '—'), el('td', {}, r.resultado ? chip(r.resultado.replace('_', ' '), r.resultado === 'recuperada' ? 'ok' : r.resultado === 'rechazada' ? 'bad' : 'mute') : '—')))))
    : el('div', {class:'empty'}, el('p', {}, 'Aún no hay recordatorios registrados.'), el('span', {class:'small muted'}, 'El MVP los registra en la tabla recordatorios (variantes A/B).')));
  $('#follow-closed').replaceChildren(quoteResults().firstChild);
  const lost = D('cotizaciones').filter((q) => q.estado === 'Perdida'), reasons = countBy(lost, (q) => q.motivo_perdida || 'Sin motivo');
  $('#follow-loss').replaceChildren(lost.length ? bars(Object.entries(reasons).sort((a, b) => b[1] - a[1]).map(([k, n]) => ({label:k, value:n, tone:'bad'}))) : empty('Sin cotizaciones perdidas.'));
  $('#follow-pqr').replaceChildren(...table(['PQR', 'Fecha', 'Cliente', 'Tipo', 'Canal', 'Referencia', 'Descripción', 'Estado', 'Días'],
    D('pqr').slice().sort((a, b) => (a.estado === 'Abierta' ? 0 : 1) - (b.estado === 'Abierta' ? 0 : 1) || (b.fecha || '').localeCompare(a.fecha || '')).map((p) => el('tr', {}, el('td', {class:'mono'}, p.pqr_id), el('td', {class:'small'}, fmtDate(p.fecha)), el('td', {}, clientName(p.cliente_id)), el('td', {}, p.tipo || '—'), el('td', {}, p.canal || '—'), el('td', {class:'mono'}, p.sku || '—'), el('td', {class:'small'}, p.descripcion || ''), el('td', {}, chip(p.estado || '—', p.estado === 'Abierta' ? 'warn' : 'ok')), el('td', {class:'n num'}, p.dias_resolucion ?? '—'))),
    {numeric:[8], emptyText:'Sin PQR registradas.'}));
}

// ---------- Inventario ----------
function renderInventory() {
  const inv = D('inventario'), reg = inv.reduce((s, r) => s + (r.stock_registrado || 0), 0), fis = inv.reduce((s, r) => s + (r.stock_fisico || 0), 0);
  const value = inv.reduce((s, r) => s + (r.stock_fisico || 0) * (r.costo_promedio_cop || 0), 0), diff = inv.filter((r) => r.stock_fisico !== r.stock_registrado).length;
  const stat = (label, val, note, tone = 'steel') => el('div', {class:'kpi kpi-' + tone}, el('span', {class:'kpi-l'}, label), el('div', {class:'kpi-v num'}, el('span', {class:'kpi-n'}, val)), el('span', {class:'kpi-b'}, note));
  $('#inv-flow').replaceChildren(
    stat('Unidades en conteo físico', fis.toLocaleString('es-CO'), `La hoja registra ${reg.toLocaleString('es-CO')}`),
    stat('Exactitud del registro', reg ? pct(fis / reg * 100) : '—', 'Conteo físico / stock registrado', reg && fis / reg >= 0.95 ? 'ok' : 'bad'),
    stat('Referencias con diferencia', String(diff), `de ${inv.length} referencias`, diff ? 'warn' : 'ok'),
    stat('Referencias a reponer', String(lowStock().length), 'En el mínimo o por debajo', lowStock().length ? 'bad' : 'ok'),
    stat('Valor a costo', cop(value), 'Conteo físico × costo promedio'));
  const q = UI.invQ.toLowerCase(), rows = inv.filter((r) => (!q || `${r.sku} ${r.producto} ${r.categoria} ${r.ubicacion}`.toLowerCase().includes(q)) && (!UI.invLow || lowStock().includes(r)));
  $('#inv-table').replaceChildren(...table(['Referencia', 'Ubicación', 'Registrado', 'Físico', 'Diferencia', 'Mínimo', 'Vendidas jul–sep', 'Estado'],
    rows.map((r) => { const low = lowStock().includes(r);
      return el('tr', {class:'click', tabindex:'0', 'aria-current': String(UI.invSel === r.sku), onclick: () => { UI.invSel = r.sku; renderInvDetail(); }, onkeydown: (e) => { if (e.key === 'Enter') { UI.invSel = r.sku; renderInvDetail(); } }},
        el('td', {}, productCell(r.sku, r.producto, r.sku)), el('td', {class:'small'}, r.ubicacion || '—'), el('td', {class:'n num'}, String(r.stock_registrado ?? '—')), el('td', {class:'n num strong'}, String(r.stock_fisico ?? '—')),
        el('td', {class:'n num ' + (r.diferencia ? '' : 'zero')}, r.diferencia === null ? '—' : (r.diferencia > 0 ? '+' : '') + r.diferencia), el('td', {class:'n num'}, String(r.stock_minimo ?? '—')), el('td', {class:'n num'}, String(r.unidades_vendidas_jul_sep ?? '—')),
        el('td', {}, low ? chip(r.stock_fisico ? `Reponer · ${r.tiempo_reposicion_dias ?? '—'} días` : 'Agotado', r.stock_fisico ? 'warn' : 'bad') : chip('OK', 'ok'))); }),
    {numeric:[2, 3, 4, 5, 6], emptyText:'Sin referencias para ese filtro.'}));
  renderInvDetail();
}
function renderInvDetail() {
  const box = $('#inv-detail'), r = D('inventario').find((x) => x.sku === UI.invSel);
  if (!r) { box.replaceChildren(empty('Elija una referencia de la tabla para ver su detalle' + (canWrite('inventario_ajuste') ? ' y registrar un conteo físico.' : '.'))); return; }
  const p = product(r.sku);
  const info = ficha([['Referencia', `${r.sku} · ${r.producto}`], ['Categoría', r.categoria], ['Ubicación', r.ubicacion], ['Costo promedio', cop(r.costo_promedio_cop)], ['Precio de lista', p ? cop(p.precio_cop) : null], ['Reposición', r.tiempo_reposicion_dias !== null ? `${r.tiempo_reposicion_dias} días` : null], ['Hoja actualizada', fmtDate(r.ultima_actualizacion_hoja)], ['Conteo físico', fmtDate(r.fecha_conteo_fisico)]]);
  const media = el('div', {class:'inv-media'}, photo(r.sku, r.producto));
  if (!canWrite('inventario_ajuste')) { box.replaceChildren(media, info); return; }
  const fis = el('input', {class:'inp', id:'inv-fis', type:'number', min:'0', step:'1', required:true, value: String(r.stock_fisico ?? 0)});
  const ubi = el('input', {class:'inp', id:'inv-ubi', value: r.ubicacion || '', maxlength:'60'});
  const btn = el('button', {class:'btn btn-navy', type:'submit'}, 'Registrar conteo');
  box.replaceChildren(media, info, el('form', {class:'res-form', onsubmit: async (e) => {
    e.preventDefault();
    const n = Number(fis.value);
    if (!Number.isInteger(n) || n < 0) { toast('El conteo debe ser un número entero mayor o igual a cero.', 'bad'); fis.focus(); return; }
    btn.disabled = true;
    try {
      await patch('inventario', r.sku, {stock_fisico: n, diferencia: r.stock_registrado === null ? null : n - r.stock_registrado, fecha_conteo_fisico: today(), ubicacion: ubi.value.trim() || null});
      await reload('inventario'); toast(`Conteo de ${r.sku} registrado: ${n} unidades.`, 'ok'); renderAllAdmin();
    } catch (ex) { toast(apiError(ex), 'bad'); btn.disabled = false; }
  }}, el('label', {class:'f', for:'inv-fis'}, 'Conteo físico', fis), el('label', {class:'f', for:'inv-ubi'}, 'Ubicación', ubi), btn));
}

// ---------- Catálogo y precios ----------
function renderCatalog() {
  const q = UI.catQ.toLowerCase(), edit = canWrite('precios'), inv = byId('inventario', 'sku');
  const rows = D('productos').filter((p) => !q || `${p.sku} ${p.producto} ${p.categoria} ${p.marca} ${p.compatibilidad} ${p.referencia_fabricante}`.toLowerCase().includes(q));
  $('#cat-sum').textContent = `${rows.length} de ${D('productos').length} referencias${edit ? ' · puede editar precios' : ''}`;
  const headers = ['Referencia', 'Categoría', 'Marca', 'Compatibilidad', 'Garantía', 'Proveedor', has('inventario') ? 'Físico' : null, 'Precio'].filter(Boolean);
  $('#cat-table').replaceChildren(...table(headers, rows.map((p) => el('tr', {},
    el('td', {}, productCell(p.sku, p.producto, `${p.sku}${p.referencia_fabricante ? ' · ' + p.referencia_fabricante : ''}`, p.especificacion ? el('div', {class:'small muted'}, p.especificacion) : null)),
    el('td', {}, p.categoria || '—'), el('td', {}, p.marca || '—'), el('td', {class:'small'}, p.compatibilidad || '—'), el('td', {}, p.garantia_meses !== null ? `${p.garantia_meses} meses` : '—'), el('td', {class:'small'}, p.proveedor || '—'),
    has('inventario') ? el('td', {class:'n num'}, inv[p.sku] ? String(inv[p.sku].stock_fisico ?? '—') : '—') : null,
    el('td', {class:'n'}, edit ? priceEditor(p) : el('span', {class:'num'}, cop(p.precio_cop))))), {numeric: has('inventario') ? [6, 7] : [6], emptyText:'Sin productos para ese filtro.'}));
}
function priceEditor(p) {
  const input = el('input', {class:'inp inp-sm', type:'number', min:'0', step:'1000', value: String(p.precio_cop), style:'width:110px', 'aria-label':`Precio de ${p.producto}`});
  const btn = el('button', {class:'btn btn-sm', type:'submit'}, 'Guardar');
  return el('form', {class:'row-btns', style:'justify-content:flex-end;flex-wrap:nowrap', onsubmit: async (e) => {
    e.preventDefault();
    const v = Number(input.value);
    if (!Number.isInteger(v) || v < 0) { toast('El precio debe ser un entero mayor o igual a cero.', 'bad'); input.focus(); return; }
    if (v === p.precio_cop) return;
    const cost = (byId('inventario', 'sku')[p.sku] || {}).costo_promedio_cop;
    if (cost && v < cost && !confirm(`El precio ${cop(v)} queda por debajo del costo promedio (${cop(cost)}). ¿Guardar de todos modos?`)) return;
    btn.disabled = true;
    try { await patch('productos', p.sku, {precio_cop: v}); await reload('productos'); toast(`Precio de ${p.sku}: ${cop(v)}.`, 'ok'); renderAllAdmin(); }
    catch (ex) { toast(apiError(ex), 'bad'); btn.disabled = false; }
  }}, input, btn);
}

// ---------- Arranque ----------
const RENDER = {resumen:renderDashboard, indicadores:renderIndicators, campanas:renderCampaigns, bandeja: () => { renderInbox(); renderDetail(); }, cotizaciones:renderQuotes, tiempos:renderTimes, seguimiento:renderFollow, inventario:renderInventory, catalogo:renderCatalog};
function renderAllAdmin() {
  applyNeeds(); renderCounts(); renderPulse();
  for (const v of UI.allowed) { try { RENDER[v](); } catch (e) { console.error(`render ${v}`, e); } }
}
async function bootAdmin() {
  document.body.append(el('div', {class:'toast', id:'toast', role:'status', hidden:true}));
  buildNav($('#nav')); hydrateIcons();
  // Sections the role cannot open were removed by applyRole, so their inputs may not exist.
  const on = (sel, ev, fn) => { const n = $(sel); if (n) n.addEventListener(ev, fn); };
  on('#quotes-q', 'input', (e) => { UI.qSearch = e.target.value; renderQuotes(); });
  on('#inv-q', 'input', (e) => { UI.invQ = e.target.value; renderInventory(); });
  on('#inv-low', 'change', (e) => { UI.invLow = e.target.checked; renderInventory(); });
  on('#cat-q', 'input', (e) => { UI.catQ = e.target.value; renderCatalog(); });
  $('#reload').addEventListener('click', async (e) => { e.currentTarget.disabled = true; try { await loadData(); renderAllAdmin(); toast('Datos actualizados.'); } catch (ex) { handleFatal(ex); } finally { $('#reload').disabled = false; } });
  router(ADMIN_NAV.flatMap((g) => g.items.map((i) => i[0])), (v) => { UI.page = v; setTitle(v); });
  await loadData();
  if (UI.src === 'solicitudes' && chatPending().length) UI.src = 'consultas_chat';
  else if (UI.src === 'solicitudes' && !D('solicitudes').length && D('interacciones').length) UI.src = 'interacciones';
  renderAllAdmin();
  if (has('consultas_chat')) setInterval(refreshChats, 20000);
}

// ===== Staff session and role-based views =====
// Keeps only the views the user's role may open. Returns false if there are none.
function applyRole(me) {
  S.me = me; me.permisos = me.permisos || {};
  const allowed = new Set(Object.keys(VIEW_SECTION).filter((v) => me.permisos[VIEW_SECTION[v]]));
  for (const g of ADMIN_NAV) g.items = g.items.filter(([id]) => allowed.has(id));
  for (let i = ADMIN_NAV.length - 1; i >= 0; i--) if (!ADMIN_NAV[i].items.length) ADMIN_NAV.splice(i, 1);
  $$('section[data-view]').forEach((s) => { if (!allowed.has(s.dataset.view)) s.remove(); });
  if (!allowed.size) return false;
  UI.allowed = allowed; UI.page = ADMIN_NAV[0].items[0][0];
  const logout = () => { CarsystemSession.logout(); location.href = '/'; };
  $('.rail .bottom').prepend(el('button', {type:'button', title:`${me.nombre} · ${me.rol} — Cerrar sesión`, 'aria-label':'Cerrar sesión', onclick:logout}, icon('lock', 18)));
  return true;
}
function staffLoginScreen(message) {
  const email = el('input', {type:'email', required:true, autocomplete:'username'}), pass = el('input', {type:'password', required:true, autocomplete:'current-password'}), err = el('div');
  const form = el('form', {class:'panel', style:'max-width:420px;margin:12vh auto;padding:28px;display:grid;gap:14px', onsubmit: async (e) => {
    e.preventDefault();
    try { await CarsystemSession.login(email.value.trim(), pass.value); location.reload(); }
    catch (ex) { err.replaceChildren(el('div', {class:'alert alert-bad'}, ex.status === 401 ? 'Correo o contraseña incorrectos.' : 'No se pudo conectar con el servidor.')); }
  }},
    el('h2', {}, 'Acceso interno'), el('p', {class:'muted'}, 'Ingrese con su usuario de Carsystem.'),
    message ? el('div', {class:'alert alert-bad'}, message) : null,
    el('label', {class:'f'}, 'Correo', email), el('label', {class:'f'}, 'Contraseña', pass), err,
    el('button', {class:'btn btn-primary', type:'submit'}, 'Ingresar'), el('a', {href:'/'}, '← Volver al portal comercial'));
  document.body.replaceChildren(form);
  email.focus();
}
function handleFatal(e) {
  if (e && e.status === 401) { CarsystemSession.logout(); staffLoginScreen('Su sesión expiró. Vuelva a ingresar.'); return; }
  console.error(e); toast('No se pudo conectar con el servidor.', 'bad');
}
CarsystemSession.me().then((me) => {
  if (!me) { staffLoginScreen(); return; }
  // Customers (cliente_taller, cliente_particular) use the commercial portal, not the internal panel.
  const clientView = {cliente_taller:'talleres', cliente_particular:'particulares'}[me.rol];
  if (clientView) { location.href = '/#' + clientView; return; }
  // Roles without operational views (admin) go to the data page.
  if (!applyRole(me)) { location.href = 'api.html'; return; }
  return bootAdmin().catch(handleFatal);
}).catch(() => staffLoginScreen('No se pudo conectar con el servidor.'));
// Atajos: G luego R/B/C/T/I/K navega
(function () { let g = 0; document.addEventListener('keydown', (e) => { if (!UI.allowed) return; const tag = (document.activeElement || {}).tagName; if (['INPUT', 'SELECT', 'TEXTAREA'].includes(tag)) return;
  if (e.key.toLowerCase() === 'g') { g = Date.now(); return; }
  if (Date.now() - g < 900) { const map = {r:'resumen', b:'bandeja', c:'cotizaciones', t:'tiempos', i:'inventario', k:'catalogo'}; const t = map[e.key.toLowerCase()]; if (t && UI.allowed.has(t)) location.hash = '#' + t; g = 0; } }); })();
