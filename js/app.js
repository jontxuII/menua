import { LocalStore, SupabaseStore, uuid } from './store.js';
import { SUPABASE_URL, SUPABASE_KEY } from './config.js';
import { altoEnHidratos, hidratosPorPersona, nutrientesPorPersona, MINIMOS_DIA } from './nutricion.js';
import { INGREDIENTES_BASE, NOMBRES_EU } from './ingredientes-base.js';
import { temporadaDe, deTemporada } from './temporada.js';
import { t, tSeccion, tUnidad, getIdioma, setIdioma, IDIOMAS } from './i18n.js';

// ------------------------------------------------------------ Constantes
// Orden aproximado de un recorrido por el supermercado
export const SECCIONES = [
  'Fruta y verdura', 'Panadería', 'Charcutería y quesos', 'Carne', 'Pescado y marisco',
  'Refrigerados', 'Lácteos y huevos', 'Despensa', 'Congelados', 'Bebidas',
  'Droguería y limpieza', 'Otros',
];
const UNIDADES = ['g', 'ml', 'ud'];
const COMIDAS = ['comida', 'cena'];
const TIPOS = ['primero', 'segundo', 'guarnicion'];

// ------------------------------------------------------------ Utilidades
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const norm = s => String(s).trim().toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');

// ---- Nombres de ingredientes en dos idiomas
// "nombre" es el nombre en castellano (se usa para nutrientes y temporada) y "nombre_eu" el de euskera.
// Si falta el de euskera se traduce con el diccionario y, si no está, se deja el castellano.
const DICC_EU = new Map(Object.entries(NOMBRES_EU).map(([es, eu]) => [norm(es), eu]));
const nombreEu = i => i.nombre_eu || DICC_EU.get(norm(i.nombre)) || i.nombre;
const nomIng = i => getIdioma() === 'eu' ? nombreEu(i) : i.nombre;
const mayus = s => s.charAt(0).toUpperCase() + s.slice(1);
// Busca un ingrediente por su nombre en cualquiera de los dos idiomas
function buscarIngrediente(lista, txt) {
  const n = norm(txt);
  return lista.find(i => norm(i.nombre) === n) || lista.find(i => norm(nombreEu(i)) === n);
}
// Ingrediente nuevo a partir de lo escrito: si viene del catálogo, con sus dos nombres
function ingredienteNuevo(txt, base, unidad, seccion) {
  const escrito = mayus(txt.trim());
  if (base) return { id: uuid(), nombre: base.nombre, nombre_eu: nombreEu(base), unidad, seccion };
  return getIdioma() === 'eu' ? { id: uuid(), nombre: escrito, nombre_eu: escrito, unidad, seccion }
    : { id: uuid(), nombre: escrito, nombre_eu: null, unidad, seccion };
}
const opcionesIng = () => catalogoIngredientes().map(i => `<option value="${esc(nomIng(i))}">`).join('');
const num = n => Number(n).toLocaleString('es-ES', { maximumFractionDigits: 2 });

const iso = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const fecha = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
const addDias = (s, n) => { const d = fecha(s); d.setDate(d.getDate() + n); return iso(d); };
function semanaInicial() {
  const hoy = new Date();
  const lunes = new Date(hoy.getFullYear(), hoy.getMonth(), hoy.getDate() - ((hoy.getDay() + 6) % 7));
  // Sábado y domingo se planifica la semana siguiente
  if (hoy.getDay() === 0 || hoy.getDay() === 6) lunes.setDate(lunes.getDate() + 7);
  return iso(lunes);
}
const mes = d => t('meses')[d.getMonth()];
function fmtSemana(s) {
  const a = fecha(s), b = fecha(addDias(s, 6));
  return a.getMonth() === b.getMonth()
    ? `${a.getDate()} – ${b.getDate()} ${mes(b)}`
    : `${a.getDate()} ${mes(a)} – ${b.getDate()} ${mes(b)}`;
}

function fmtCantidad(q, u) {
  if (u === 'ud') return `${Math.ceil(q - 1e-9)} ${tUnidad('ud')}`;
  const v = Math.ceil(q / 10 - 1e-9) * 10; // redondeo hacia arriba a 10 g/ml
  if (v >= 1000) return `${num(v / 1000)} ${u === 'g' ? 'kg' : 'l'}`;
  return `${v} ${u}`;
}

function toast(msg) {
  const t = $('#toast');
  t.textContent = msg;
  t.classList.add('show');
  clearTimeout(toast._t);
  toast._t = setTimeout(() => t.classList.remove('show'), 2600);
}

// ------------------------------------------------------------ Estado
const CFG_KEY = 'ms.config';
const cfg = Object.assign(
  { adultos: 2, ninos: 1, factorNino: 0.75, sbUrl: '', sbKey: '', session: null },
  JSON.parse(localStorage.getItem(CFG_KEY) || '{}'),
);
// Si la URL y la clave vienen en config.js, solo hace falta email y contraseña
if (!cfg.sbUrl) cfg.sbUrl = SUPABASE_URL;
if (!cfg.sbKey) cfg.sbKey = SUPABASE_KEY;
// Mínimos diarios por persona (configurables en Ajustes)
cfg.minimos = { ...MINIMOS_DIA, ...(cfg.minimos || {}) };
const guardarCfg = () => localStorage.setItem(CFG_KEY, JSON.stringify(cfg));
const comensales = () => cfg.adultos + cfg.ninos * cfg.factorNino;

let store;
let semana = semanaInicial();
let editandoMenu = false; // Menú: vista simple (false) o editable (true)
const D = () => store.data;

async function iniciarStore() {
  if (cfg.sbUrl && cfg.sbKey && cfg.session) {
    try {
      const s = new SupabaseStore(cfg, ses => { cfg.session = ses; guardarCfg(); });
      await s.load();
      store = s;
      return;
    } catch (e) {
      toast(t('sinConexion', { m: e.message }));
    }
  }
  store = new LocalStore();
  await store.load();
}

async function guardando(fn) {
  try { await fn(); }
  catch (e) { console.error(e); toast(t('noGuardar', { m: e.message })); }
}

// ------------------------------------------------------------ Router
const vistas = { ingredientes: vistaIngredientes, importar: vistaImportar, simple: vistaSimple, menu: vistaMenu, platos: vistaPlatos, plato: vistaPlato, lista: vistaLista, ajustes: vistaAjustes, unirse: vistaUnirse };

function render() {
  const [ruta, arg] = (location.hash.slice(1) || 'menu').split('/');
  const v = vistas[ruta] || vistaMenu;
  $$('nav.tabs a').forEach(a => a.classList.toggle('activo', a.dataset.tab === ({ plato: 'platos', simple: 'platos', importar: 'platos', ingredientes: 'platos', unirse: 'ajustes' }[ruta] || ruta)));
  $$('nav.tabs a').forEach(a => { a.querySelector('b').textContent = t(`tab.${a.dataset.tab}`); });
  $('#modo').textContent = store.tipo === 'supabase' ? '☁︎' : '';
  v($('#vista'), arg);
  window.scrollTo(0, 0);
}
window.addEventListener('hashchange', render);

function cabeceraSemana(titulo, boton = '') {
  return `
    <header class="top">
      <div class="tit-fila"><h1>${titulo}</h1>${boton}</div>
      <div class="semana">
        <button class="icono" data-sem="-1" aria-label="${t('semAnterior')}">‹</button>
        <span>${fmtSemana(semana)}</span>
        <button class="icono" data-sem="1" aria-label="${t('semSiguiente')}">›</button>
      </div>
    </header>`;
}
function enlazarSemana(el) {
  $$('[data-sem]', el).forEach(b => b.onclick = () => { semana = addDias(semana, 7 * Number(b.dataset.sem)); render(); });
}

const platosOrdenados = () => [...D().platos].sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'));

// ------------------------------------------------------------ Ficha de un plato (solo lectura)
// Icono del botón que abre la ficha. Para usar un emoji en su lugar: const ICONO_VER = '📖';
const ICONO_VER = `<svg class="ico-ver" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor"
  stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
  <path d="M12 6.5C10 5 7 4.5 3.5 5v13c3.5-.5 6.5 0 8.5 1.5 2-1.5 5-2 8.5-1.5V5C17 4.5 14 5 12 6.5z"/><path d="M12 6.5v13"/></svg>`;
function verPlato(id) {
  const p = D().platos.find(x => x.id === id);
  if (!p) return;
  const n = comensales();
  const ings = D().plato_ingredientes.filter(pi => pi.plato_id === p.id).map(pi => {
    const i = D().ingredientes.find(x => x.id === pi.ingrediente_id);
    return i && { nombre: nomIng(i), cant: fmtCantidad(pi.cantidad * n / p.raciones, i.unidad) };
  }).filter(Boolean).sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'));
  const pasos = String(p.receta || '').split(/\n+/).map(l => l.replace(/^\s*(\d+[.)-]?|[-•*])\s*/, '').trim()).filter(Boolean);
  const nut = nutrientesPorPersona(p, D());
  const capa = document.createElement('div');
  capa.className = 'ficha-capa';
  capa.innerHTML = `
    <article class="ficha" role="dialog" aria-modal="true" aria-label="${esc(p.nombre)}">
      <button class="icono cerrar" aria-label="${t('cerrar')}">✕</button>
      <p class="ficha-tipo">${t('tipo1.' + p.tipo)}${deTemporada(p, D()) ? ` · 🌱 ${t('deTemporada')}` : ''}</p>
      <h2>${esc(p.nombre)}</h2>
      <p class="ficha-nut">🍞 ${Math.round(nut.hc)} g · 🥦 ${Math.round(nut.verdura)} g · 🍗 ${Math.round(nut.proteina)} g <small>${t('porPersona')}</small></p>
      <h3>${t('ingredientes')} <small>${t('paraCasa', { n: num(n) })}</small></h3>
      ${ings.length ? `<ul class="ficha-ings">${ings.map(i => `<li><span>${esc(i.nombre)}</span><span>${i.cant}</span></li>`).join('')}</ul>`
        : `<p class="ayuda">${t('sinIngredientes')}</p>`}
      <p class="ayuda">${t('recetaOriginal', { n: num(p.raciones) })}</p>
      ${pasos.length ? `<h3>${t('pasoAPaso')}</h3><ol class="ficha-pasos">${pasos.map(x => `<li>${esc(x)}</li>`).join('')}</ol>` : ''}
      <a class="boton" href="#plato/${p.id}" id="ficha-editar">${t('editarPlato')}</a>
    </article>`;
  const cerrar = () => { capa.classList.remove('abierta'); setTimeout(() => capa.remove(), 200); removeEventListener('keydown', esc_); };
  const esc_ = e => { if (e.key === 'Escape') cerrar(); };
  capa.addEventListener('click', e => { if (e.target === capa) cerrar(); });
  $('.cerrar', capa).onclick = cerrar;
  $('#ficha-editar', capa).onclick = () => cerrar();
  addEventListener('keydown', esc_);
  document.body.append(capa);
  requestAnimationFrame(() => capa.classList.add('abierta'));
}

// ------------------------------------------------------------ Vista: Menú
// Platos fijos de cada comida: la comida lleva 1º y 2º; la cena, un plato.
// Además, cada comida admite hasta 5 guarniciones (osagarriak), cada una con su ración.
const FIJOS_DE = { comida: ['primero', 'segundo'], cena: ['primero'] };
const MAX_GUARN = 5;
const HUECOS_GUARN = ['guarnicion', 'guarnicion2', 'guarnicion3', 'guarnicion4', 'guarnicion5'];
const esGuarn = o => String(o || '').startsWith('guarnicion');
const RACIONES = [0.5, 1, 1.5];
const txtRacion = r => ({ 0.5: '½', 1: '1', 1.5: '1½' }[r] || num(r));

// Tipos de plato que se ofrecen en cada hueco del menú, en este orden
const TIPOS_HUECO = {
  'comida.primero': ['primero'],
  'comida.segundo': ['segundo'],
  'cena.primero': ['segundo', 'primero'],
  guarnicion: ['guarnicion', 'primero', 'segundo'],
};
function opcionesPlatos(tipos) {
  const todos = platosOrdenados();
  return tipos.map(tp => {
    const lista = todos.filter(p => p.tipo === tp);
    if (!lista.length) return '';
    const ops = lista.map(p => `<option value="${p.id}">${deTemporada(p, D()) ? '🌱 ' : ''}${altoEnHidratos(p, D()) ? '🍞 ' : ''}${esc(p.nombre)}</option>`).join('');
    return tipos.length > 1 ? `<optgroup label="${t('tipos.' + tp)}">${ops}</optgroup>` : ops;
  }).join('');
}

const marcaHC = p => (deTemporada(p, D()) ? ` <span class="hc" title="${t('deTemporada')}">🌱</span>` : '')
  + (altoEnHidratos(p, D()) ? ` <span class="hc" title="${t('altoHidratos')}">🍞</span>` : '');
const racionDe = m => Number(m.racion) || 1;

function vistaMenuLectura(el) {
  const menu = D().menu.filter(m => m.semana === semana);
  const hoy = iso(new Date());
  const platoDe = id => D().platos.find(p => p.id === id);
  let hayHC = false;
  const lineas = (dia, c) => {
    const filas = menu.filter(x => x.dia === dia && x.comida === c);
    const orden = [...FIJOS_DE[c], ...HUECOS_GUARN];
    filas.sort((a, b) => orden.indexOf(a.orden || 'primero') - orden.indexOf(b.orden || 'primero'));
    return filas.map(m => {
      const p = platoDe(m.plato_id);
      if (!p) return '';
      if (altoEnHidratos(p, D())) hayHC = true;
      const g = esGuarn(m.orden);
      const r = racionDe(m) !== 1 ? ` <small class="racion">(${txtRacion(racionDe(m))})</small>` : '';
      const ver = g ? '' : ` <button class="ver" data-ver="${p.id}" aria-label="${t('verPlato')}">${ICONO_VER}</button>`;
      return `<li class="${g ? 'guarnicion' : ''}">${g ? '<span class="pre">+ </span>' : ''}${esc(p.nombre)}${r}${marcaHC(p)}${ver}</li>`;
    }).join('');
  };
  // Comprobación del día: mínimos de hidratos, verdura y proteína (comida + cena)
  const ICONOS = { hc: '🍞', verdura: '🥦', proteina: '🍗' };
  let hayChecks = false;
  const checksDia = dia => {
    const filas = menu.filter(m => m.dia === dia && platoDe(m.plato_id));
    if (!filas.length) return '';
    hayChecks = true;
    const tot = { hc: 0, verdura: 0, proteina: 0 };
    for (const m of filas) {
      const n = nutrientesPorPersona(platoDe(m.plato_id), D());
      for (const k in tot) tot[k] += n[k] * racionDe(m);
    }
    const ok = k => tot[k] >= cfg.minimos[k];
    const todo = Object.keys(tot).every(ok);
    return `<span class="checks ${todo ? 'todo' : ''}" title="${Object.keys(tot).map(k => `${t('nut.' + k)}: ${Math.round(tot[k])} g`).join(' · ')}">
      ${Object.keys(ICONOS).map(k => `<span class="chk ${ok(k) ? 'ok' : 'no'}">${ICONOS[k]}</span>`).join('')}${todo ? '<span class="chk-todo">✓</span>' : ''}</span>`;
  };
  const dias = t('dias').map((dia, i) => {
    const f = addDias(semana, i);
    return `
      <section class="tarjeta dia lectura ${f === hoy ? 'hoy' : ''}" data-dia-tarjeta="${i + 1}">
        <h2>${dia} <small>${fecha(f).getDate()} ${mes(fecha(f))}</small>${checksDia(i + 1)}</h2>
        ${COMIDAS.map(c => {
          const l = lineas(i + 1, c);
          return `<div class="comida-l"><span class="etq">${t(c)}</span>${l ? `<ul>${l}</ul>` : '<span class="nada">—</span>'}</div>`;
        }).join('')}
      </section>`;
  }).join('');
  el.innerHTML = `
    ${cabeceraSemana(t('tab.menu'), `<button class="boton-cab" id="editar">${t('modificar')}</button>`)}
    <main>
      ${dias}
      ${menu.length ? `<p class="ayuda">↕︎ ${t('arrastrarAyuda')}</p>` : ''}
      ${hayHC ? `<p class="ayuda">🍞 = ${t('altoHidratosAyuda')}</p>` : ''}
      ${menu.some(m => { const p = platoDe(m.plato_id); return p && deTemporada(p, D()); }) ? `<p class="ayuda">🌱 = ${t('temporadaAyuda')}</p>` : ''}
      ${hayChecks ? `<p class="ayuda">${t('checksAyuda', cfg.minimos)}</p>` : ''}
      <div class="acciones">
        <a class="boton primario" href="#lista">${t('verLista')}</a>
      </div>
    </main>`;
  $('#editar', el).onclick = () => { editandoMenu = true; render(); };
  $$('[data-ver]', el).forEach(b => b.onclick = e => { e.stopPropagation(); verPlato(b.dataset.ver); });
  enlazarSemana(el);
  arrastrarDias(el);
}

// Mover un día completo a otra posición de la semana: los días intermedios se desplazan.
async function moverDia(desde, hasta) {
  if (desde === hasta) return;
  const orden = [1, 2, 3, 4, 5, 6, 7];
  orden.splice(orden.indexOf(desde), 1);
  orden.splice(hasta - 1, 0, desde);
  const nuevoDia = {}; // día antiguo -> día nuevo
  orden.forEach((viejo, i) => { nuevoDia[viejo] = i + 1; });
  const filas = D().menu.filter(m => m.semana === semana);
  await guardando(() => store.reemplazar('menu', { semana }, filas.map(m => ({ ...m, dia: nuevoDia[m.dia] }))));
  render();
}

// Pulsación larga sobre un día (o arrastrar con el ratón) para moverlo
function arrastrarDias(el) {
  const tarjetas = $$('[data-dia-tarjeta]', el);
  let arrastre = null, timer = null, inicio = null, autoScroll = null;

  const destinoEn = y => {
    let mejor = null;
    for (const t2 of tarjetas) {
      if (t2 === arrastre.tarjeta) continue; // la que se arrastra se mueve con el dedo
      const r = t2.getBoundingClientRect();
      if (y >= r.top && y <= r.bottom) return t2;
      if (!mejor || Math.abs(y - (r.top + r.bottom) / 2) < mejor.d) mejor = { t2, d: Math.abs(y - (r.top + r.bottom) / 2) };
    }
    return mejor?.t2;
  };
  const marcar = y => {
    arrastre.y = y;
    arrastre.tarjeta.style.transform = `translateY(${y - arrastre.y0}px) scale(1.02)`;
    // Si el dedo vuelve a su sitio, no se mueve nada
    const r0 = arrastre.rect0;
    const d = y >= r0.top - (scrollY - arrastre.scroll0) && y <= r0.bottom - (scrollY - arrastre.scroll0) ? arrastre.tarjeta : destinoEn(y);
    tarjetas.forEach(x => x.classList.toggle('destino', x === d && x !== arrastre.tarjeta));
    arrastre.destino = d;
  };
  const bucleScroll = () => {
    if (!arrastre) return;
    const y = arrastre.y, h = innerHeight, borde = 80;
    const v = y < borde ? -(borde - y) / 4 : y > h - borde - 60 ? (y - (h - borde - 60)) / 4 : 0;
    if (v) { scrollBy(0, v); arrastre.y0 -= v; marcar(y); }
    autoScroll = requestAnimationFrame(bucleScroll);
  };
  const empezar = (tarjeta, y) => {
    arrastre = { tarjeta, y0: y, y, destino: tarjeta, rect0: tarjeta.getBoundingClientRect(), scroll0: scrollY };
    tarjeta.classList.add('arrastrando');
    document.body.classList.add('sin-seleccion');
    navigator.vibrate?.(15);
    autoScroll = requestAnimationFrame(bucleScroll);
  };
  const terminar = () => {
    clearTimeout(timer); timer = null;
    if (!arrastre) return;
    cancelAnimationFrame(autoScroll);
    const { tarjeta, destino } = arrastre;
    arrastre = null;
    document.body.classList.remove('sin-seleccion');
    tarjetas.forEach(x => { x.classList.remove('destino', 'arrastrando'); x.style.transform = ''; });
    if (destino && destino !== tarjeta) moverDia(Number(tarjeta.dataset.diaTarjeta), Number(destino.dataset.diaTarjeta));
  };

  tarjetas.forEach(tarjeta => {
    // Táctil: mantener pulsado ~0,4 s para levantar el día
    tarjeta.addEventListener('touchstart', e => {
      if (e.touches.length !== 1) return;
      inicio = { x: e.touches[0].clientX, y: e.touches[0].clientY };
      timer = setTimeout(() => empezar(tarjeta, inicio.y), 400);
    }, { passive: true });
    tarjeta.addEventListener('touchmove', e => {
      const p = e.touches[0];
      if (arrastre) { e.preventDefault(); marcar(p.clientY); return; }
      if (timer && Math.hypot(p.clientX - inicio.x, p.clientY - inicio.y) > 10) { clearTimeout(timer); timer = null; }
    }, { passive: false });
    tarjeta.addEventListener('touchend', terminar);
    tarjeta.addEventListener('touchcancel', terminar);
    tarjeta.addEventListener('contextmenu', e => { if (arrastre || timer) e.preventDefault(); });
    // Ratón (ordenador)
    tarjeta.addEventListener('mousedown', e => {
      if (e.button !== 0) return;
      inicio = { x: e.clientX, y: e.clientY };
      timer = setTimeout(() => empezar(tarjeta, e.clientY), 300);
      const mover = ev => { if (arrastre) marcar(ev.clientY); };
      const soltar = () => { removeEventListener('mousemove', mover); removeEventListener('mouseup', soltar); terminar(); };
      addEventListener('mousemove', mover);
      addEventListener('mouseup', soltar);
    });
  });
}

function vistaMenu(el) {
  if (!editandoMenu) return vistaMenuLectura(el);
  const menu = D().menu.filter(m => m.semana === semana);
  const ops = {};
  for (const [k, tipos] of Object.entries(TIPOS_HUECO)) ops[k] = opcionesPlatos(tipos);
  const hoy = iso(new Date());
  const etiqueta = (c, o) => t(c === 'cena' && o === 'primero' ? 'orden.unico' : `orden.${o}`);
  const filaGuarn = (dia, c, o, platoId = '', racion = 1) => `
    <div class="fila guarn" data-fila="${o}">
      <span class="etq">${t('orden.guarnicion')}</span>
      <select data-dia="${dia}" data-comida="${c}" data-orden="${o}" aria-label="${t(c)} · ${t('orden.guarnicion')}">
        <option value="">—</option>${ops.guarnicion}
      </select>
      <select class="racion" aria-label="${t('racion')}">${RACIONES.map(r => `<option value="${r}" ${r === racion ? 'selected' : ''}>${txtRacion(r)}</option>`).join('')}</select>
      <button class="icono quitar" data-quitar-fila aria-label="${t('quitar')}">✕</button>
    </div>`;

  el.innerHTML = `
    ${cabeceraSemana(t('tab.menu'), `<button class="boton-cab primario" id="listo">${t('listo')}</button>`)}
    <main>
      ${t('dias').map((dia, i) => {
        const f = addDias(semana, i);
        return `
        <section class="tarjeta dia ${f === hoy ? 'hoy' : ''}">
          <h2>${dia} <small>${fecha(f).getDate()} ${mes(fecha(f))}</small></h2>
          ${COMIDAS.map(c => {
            const guarns = menu.filter(m => m.dia === i + 1 && m.comida === c && esGuarn(m.orden))
              .sort((a, b) => HUECOS_GUARN.indexOf(a.orden) - HUECOS_GUARN.indexOf(b.orden));
            return `
            <div class="comida" data-dia="${i + 1}" data-comida="${c}">
              <div class="comida-tit"><span>${t(c)}</span>
                <span class="mases">
                  ${c === 'comida' ? `<button class="mas" data-mas="segundo">＋ ${t('mas.segundo')}</button>` : ''}
                  <button class="mas" data-mas-guarn ${guarns.length >= MAX_GUARN ? 'hidden' : ''}>＋ ${t('mas.guarnicion')}</button>
                </span>
              </div>
              ${FIJOS_DE[c].map(o => `
              <div class="fila ${o === 'primero' ? '' : 'extra'}" data-fila="${o}">
                <span class="etq">${etiqueta(c, o)}</span>
                <select data-dia="${i + 1}" data-comida="${c}" data-orden="${o}" aria-label="${t(c)} · ${etiqueta(c, o)}">
                  <option value="">—</option>${ops[`${c}.${o}`]}
                </select>
                <button class="ver" data-ver-sel aria-label="${t('verPlato')}" hidden>${ICONO_VER}</button>
                ${o === 'primero' ? '' : `<button class="icono quitar" data-quitar-fila aria-label="${t('quitar')}">✕</button>`}
              </div>`).join('')}
              <div class="guarns">${guarns.map(m => filaGuarn(i + 1, c, m.orden, m.plato_id, racionDe(m))).join('')}</div>
            </div>`;
          }).join('')}
        </section>`;
      }).join('')}
      <div class="acciones">
        <a class="boton primario" href="#lista">${t('verLista')}</a>
        <button class="boton" id="copiar">${t('copiarSemana')}</button>
        <button class="boton peligro" id="vaciar">${t('vaciarSemana')}</button>
      </div>
    </main>`;

  const ponerValor = (s, platoId) => {
    if (![...s.options].some(op => op.value === platoId)) {
      const p = D().platos.find(x => x.id === platoId);
      if (p) s.add(new Option(p.nombre, p.id));
    }
    s.value = platoId;
  };
  for (const m of menu) {
    const s = $(`select[data-dia="${m.dia}"][data-comida="${m.comida}"][data-orden="${m.orden || 'primero'}"]`, el);
    if (!s) continue;
    ponerValor(s, m.plato_id);
    if (m.orden === 'segundo') {
      const bloque = s.closest('.comida');
      $('[data-fila="segundo"]', bloque).classList.add('visible');
      $('[data-mas="segundo"]', bloque).hidden = true;
    }
  }

  const guardar = (s, valor) => guardando(async () => {
    const clave = { semana, dia: Number(s.dataset.dia), comida: s.dataset.comida, orden: s.dataset.orden };
    await store.remove('menu', clave);
    if (!valor) return;
    const fila = { ...clave, plato_id: valor };
    const r = s.closest('.fila').querySelector('.racion');
    if (r && Number(r.value) !== 1) fila.racion = Number(r.value);
    await store.insert('menu', [fila]);
  });
  const actualizarMas = bloque => { $('[data-mas-guarn]', bloque).hidden = $$('.guarns .fila', bloque).length >= MAX_GUARN; };
  const enlazarFila = fila => {
    const s = $('select[data-orden]', fila);
    s.onchange = () => guardar(s, s.value);
    const r = $('.racion', fila);
    if (r) r.onchange = () => { if (s.value) guardar(s, s.value); };
    $('[data-quitar-fila]', fila).onclick = () => {
      const bloque = fila.closest('.comida');
      if (s.value) guardar(s, '');
      if (fila.classList.contains('guarn')) { fila.remove(); actualizarMas(bloque); return; }
      s.value = '';
      fila.classList.remove('visible');
      $(`[data-mas="${fila.dataset.fila}"]`, bloque).hidden = false;
    };
  };
  $$('.fila', el).forEach(f => { if ($('[data-quitar-fila]', f)) enlazarFila(f); else { const s = $('select', f); s.onchange = () => guardar(s, s.value); } });
  $$('[data-mas="segundo"]', el).forEach(b => b.onclick = () => {
    const bloque = b.closest('.comida');
    $('[data-fila="segundo"]', bloque).classList.add('visible');
    b.hidden = true;
    $('[data-fila="segundo"] select', bloque).focus();
  });
  $$('[data-mas-guarn]', el).forEach(b => b.onclick = () => {
    const bloque = b.closest('.comida');
    const usados = $$('.guarns .fila', bloque).map(f => f.dataset.fila);
    const libre = HUECOS_GUARN.find(o => !usados.includes(o));
    if (!libre) return;
    const tmp = document.createElement('div');
    tmp.innerHTML = filaGuarn(bloque.dataset.dia, bloque.dataset.comida, libre);
    const fila = tmp.firstElementChild;
    $('.guarns', bloque).append(fila);
    enlazarFila(fila);
    actualizarMas(bloque);
    $('select', fila).focus();
  });
  $('#listo', el).onclick = () => { editandoMenu = false; render(); };
  // Ojo para ver la ficha del primer o segundo plato elegido
  $$('[data-ver-sel]', el).forEach(b => {
    const s = $('select', b.closest('.fila'));
    const act = () => { b.hidden = !s.value; };
    act();
    s.addEventListener('change', act);
    b.onclick = () => verPlato(s.value);
  });
  $('#copiar', el).onclick = () => guardando(async () => {
    const ant = D().menu.filter(m => m.semana === addDias(semana, -7));
    if (!ant.length) return toast(t('semanaAnteriorVacia'));
    if (menu.length && !confirm(t('confirmSustituir'))) return;
    await store.reemplazar('menu', { semana }, ant.map(m => ({ ...m, semana })));
    render();
  });
  $('#vaciar', el).onclick = () => guardando(async () => {
    if (!menu.length || !confirm(t('confirmVaciar'))) return;
    await store.remove('menu', { semana });
    render();
  });
  enlazarSemana(el);
}

// ------------------------------------------------------------ Vista: Platos
// ------------------------------------------------------------ Vista: Alimento simple (guarnición rápida)
// Un alimento (merluza, trigueros…) con su categoría y la ración de una persona.
// Se guarda como guarnición de 1 ración con un solo ingrediente.
const CATEGORIAS = ['proteina', 'verdura', 'hc'];
function vistaSimple(el) {
  el.innerHTML = `
    <header class="top">
      <a class="volver" href="#platos">‹ ${t('tab.platos')}</a>
      <h1>${t('simpleTitulo')}</h1>
    </header>
    <main>
      <p class="ayuda">${t('simpleAyuda')}</p>
      <section class="tarjeta">
        <label class="campo"><span>${t('nombre')}</span>
          <input id="s-nombre" list="dl-ing" placeholder="${t('simpleEj')}" autocomplete="off"></label>
        <label class="fila"><span class="etq">${t('categoria')}</span>
          <select id="s-cat">${CATEGORIAS.map(c => `<option value="${c}">${t('cat.' + c)}</option>`).join('')}</select></label>
        <label class="fila"><span class="etq">${t('racionPersona')}</span>
          <span class="con-sufijo"><input id="s-cant" type="number" min="0" step="any" inputmode="decimal" value="150">
          <select id="s-unidad" style="width:auto">${UNIDADES.map(u => `<option value="${u}">${tUnidad(u)}</option>`).join('')}</select></span></label>
        <label class="fila"><span class="etq">${t('seccion')}</span>
          <select id="s-seccion">${SECCIONES.map(s => `<option value="${s}">${tSeccion(s)}</option>`).join('')}</select></label>
      </section>
      <datalist id="dl-ing">${opcionesIng()}</datalist>
      <div class="acciones"><button class="boton primario" id="s-guardar">${t('guardar')}</button></div>
    </main>`;
  // Sugerencias según el nombre
  $('#s-nombre', el).addEventListener('change', e => {
    const ex = buscarIngrediente(catalogoIngredientes(), e.target.value);
    if (ex) { $('#s-unidad', el).value = ex.unidad; $('#s-seccion', el).value = ex.seccion; }
    const n = norm(ex ? ex.nombre : e.target.value);
    const sec = ex?.seccion;
    $('#s-cat', el).value = sec === 'Fruta y verdura' && !/patata|batata|boniato|platano/.test(n) ? 'verdura'
      : /arroz|pasta|macarron|espagueti|fideo|patata|batata|pan|cuscus|quinoa|maiz|platano/.test(n) ? 'hc' : 'proteina';
    if ($('#s-unidad', el).value === 'ud') $('#s-cant', el).value = 1;
    else $('#s-cant', el).value = $('#s-cat', el).value === 'verdura' ? 200 : $('#s-cat', el).value === 'hc' ? 70 : 150;
  });
  $('#s-guardar', el).onclick = () => guardando(async () => {
    const nombre = $('#s-nombre', el).value.trim();
    const cantidad = Number(String($('#s-cant', el).value).replace(',', '.'));
    if (!nombre) return toast(t('faltaNombre'));
    if (!(cantidad > 0)) return toast(t('faltaCantidad', { n: nombre }));
    const nombreOk = mayus(nombre);
    let ing = buscarIngrediente(D().ingredientes, nombre);
    if (!ing) {
      ing = ingredienteNuevo(nombre, buscarIngrediente(catalogoIngredientes(), nombre), $('#s-unidad', el).value, $('#s-seccion', el).value);
      await store.insert('ingredientes', [ing]);
    }
    const plato = { id: uuid(), nombre: nombreOk, raciones: 1, tipo: 'guarnicion', categoria: $('#s-cat', el).value };
    await store.insert('platos', [plato]);
    await store.insert('plato_ingredientes', [{ plato_id: plato.id, ingrediente_id: ing.id, cantidad }]);
    toast(t('platoGuardado'));
    location.hash = '#platos';
  });
}

// ------------------------------------------------------------ Vista: Importar / exportar recetario
// Formatos admitidos:
//  · JSON del propio recetario: { "platos": [ { nombre, tipo, raciones, receta, categoria,
//      ingredientes: [ { nombre, cantidad, unidad, seccion } ] } ] }
//  · JSON de la copia de seguridad de Ajustes (platos + ingredientes + plato_ingredientes)
//  · CSV, una fila por ingrediente: plato;tipo;raciones;ingrediente;cantidad;unidad;seccion
function recetarioActual() {
  const d = D();
  return {
    formato: 'menu-semanal-recetario', version: 1,
    platos: platosOrdenados().map(p => ({
      nombre: p.nombre, tipo: p.tipo, raciones: p.raciones,
      ...(p.receta ? { receta: p.receta } : {}), ...(p.categoria ? { categoria: p.categoria } : {}),
      ingredientes: d.plato_ingredientes.filter(pi => pi.plato_id === p.id).map(pi => {
        const i = d.ingredientes.find(x => x.id === pi.ingrediente_id);
        return i && { nombre: i.nombre, ...(i.nombre_eu ? { nombre_eu: i.nombre_eu } : {}), cantidad: pi.cantidad, unidad: i.unidad, seccion: i.seccion };
      }).filter(Boolean),
    })),
  };
}

function leerCSV(texto) {
  const lineas = texto.replace(/^﻿/, '').split(/\r?\n/).filter(l => l.trim());
  if (!lineas.length) return [];
  const sep = (lineas[0].match(/;/g) || []).length >= (lineas[0].match(/,/g) || []).length ? ';' : ',';
  const celdas = l => {
    const out = []; let cur = '', q = false;
    for (const ch of l) {
      if (ch === '"') q = !q;
      else if (ch === sep && !q) { out.push(cur.trim()); cur = ''; }
      else cur += ch;
    }
    out.push(cur.trim());
    return out;
  };
  let filas = lineas.map(celdas);
  if (/plato|platera/i.test(filas[0][0])) filas = filas.slice(1); // cabecera
  const platos = new Map();
  for (const [plato, tipo, raciones, ing, cant, unidad, seccion] of filas) {
    if (!plato) continue;
    if (!platos.has(plato)) platos.set(plato, { nombre: plato, tipo, raciones: Number(String(raciones).replace(',', '.')) || 4, ingredientes: [] });
    if (ing) platos.get(plato).ingredientes.push({ nombre: ing, cantidad: Number(String(cant).replace(',', '.')) || 0, unidad, seccion });
  }
  return [...platos.values()];
}

function leerRecetario(texto) {
  const tx = texto.trim();
  if (!tx.startsWith('{') && !tx.startsWith('[')) return leerCSV(texto);
  const j = JSON.parse(tx);
  const lista = Array.isArray(j) ? j : j.platos;
  if (!Array.isArray(lista)) throw new Error(t('formatoMal'));
  // Copia de seguridad: platos sin "ingredientes" pero con tablas aparte
  if (!Array.isArray(j) && Array.isArray(j.plato_ingredientes) && Array.isArray(j.ingredientes)) {
    return lista.map(p => ({
      ...p,
      ingredientes: j.plato_ingredientes.filter(pi => pi.plato_id === p.id).map(pi => {
        const i = j.ingredientes.find(x => x.id === pi.ingrediente_id);
        return i && { nombre: i.nombre, ...(i.nombre_eu ? { nombre_eu: i.nombre_eu } : {}), cantidad: pi.cantidad, unidad: i.unidad, seccion: i.seccion };
      }).filter(Boolean),
    }));
  }
  return lista;
}

// Normaliza los valores de un plato importado
function limpiarPlato(p) {
  const tipoTxt = norm(p.tipo || '');
  const tipo = TIPOS.includes(p.tipo) ? p.tipo
    : /guarn|osagar/.test(tipoTxt) ? 'guarnicion'
    : /primer|lehen|1/.test(tipoTxt) ? 'primero' : 'segundo';
  return {
    nombre: String(p.nombre || '').trim(),
    tipo,
    raciones: Number(p.raciones) > 0 ? Number(p.raciones) : 4,
    receta: p.receta ? String(p.receta) : null,
    categoria: ['proteina', 'verdura', 'hc'].includes(p.categoria) ? p.categoria : null,
    ingredientes: (p.ingredientes || []).map(i => ({
      nombre: String(i.nombre || '').trim(),
      nombre_eu: i.nombre_eu ? String(i.nombre_eu).trim() : null,
      cantidad: Number(i.cantidad) || 0,
      unidad: UNIDADES.includes(i.unidad) ? i.unidad : null,
      seccion: SECCIONES.includes(i.seccion) ? i.seccion : null,
    })).filter(i => i.nombre && i.cantidad > 0),
  };
}

function vistaImportar(el) {
  el.innerHTML = `
    <header class="top">
      <a class="volver" href="#platos">‹ ${t('tab.platos')}</a>
      <h1>${t('recetario')}</h1>
    </header>
    <main>
      <section class="tarjeta">
        <p class="ayuda">${t('importarAyuda')}</p>
        <label class="boton primario">${t('elegirArchivo')}<input type="file" id="archivo" accept=".json,.csv,application/json,text/csv,text/plain" hidden></label>
        <div id="vista-previa"></div>
      </section>
      <h3 class="sub">${t('exportarTitulo')}</h3>
      <section class="tarjeta">
        <p class="ayuda">${t('exportarAyuda')}</p>
        <button class="boton" id="exportar-rec">${t('exportarRecetario')}</button>
      </section>
    </main>`;

  $('#exportar-rec', el).onclick = () => {
    const blob = new Blob([JSON.stringify(recetarioActual(), null, 2)], { type: 'application/json' });
    const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(blob), download: `recetario-${iso(new Date())}.json` });
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  };

  $('#archivo', el).onchange = async e => {
    const f = e.target.files[0];
    if (!f) return;
    let platos;
    try { platos = leerRecetario(await f.text()).map(limpiarPlato).filter(p => p.nombre); }
    catch (err) { return toast(t('noLeerCopia', { m: err.message })); }
    const existentes = new Set(D().platos.map(p => norm(p.nombre)));
    const vistos = new Set();
    const items = platos.map(p => {
      const k = norm(p.nombre);
      const repetido = existentes.has(k) || vistos.has(k);
      vistos.add(k);
      return { p, repetido };
    });
    const nuevos = items.filter(x => !x.repetido);
    $('#vista-previa', el).innerHTML = `
      <p><strong>${t('importarResumen', { n: nuevos.length, r: items.length - nuevos.length })}</strong></p>
      <ul class="previa">${items.map(({ p, repetido }) => `
        <li class="${repetido ? 'repetido' : ''}">
          <span>${esc(p.nombre)} <small>· ${t('tipo1.' + p.tipo)} · ${p.ingredientes.length} ${t('ingredientes').toLowerCase()}</small></span>
          ${repetido ? `<small>${t('yaExiste')}</small>` : ''}
        </li>`).join('')}</ul>
      ${nuevos.length ? `<button class="boton primario" id="importar-ok">${t('importarN', { n: nuevos.length })}</button>` : ''}`;
    const ok = $('#importar-ok', el);
    if (ok) ok.onclick = () => guardando(async () => {
      ok.disabled = true;
      const catalogo = catalogoIngredientes();
      const ingNuevos = [], platosN = [], relaciones = [];
      const buscarIng = nombre => buscarIngrediente(D().ingredientes, nombre) || buscarIngrediente(ingNuevos, nombre);
      for (const { p } of nuevos) {
        const plato = { id: uuid(), nombre: p.nombre, raciones: p.raciones, tipo: p.tipo, receta: p.receta, categoria: p.categoria };
        platosN.push(plato);
        const usados = new Map();
        for (const i of p.ingredientes) {
          let ing = buscarIng(i.nombre);
          if (!ing) {
            const base = buscarIngrediente(catalogo, i.nombre);
            ing = { id: uuid(), nombre: base?.nombre || mayus(i.nombre),
              nombre_eu: i.nombre_eu || (base ? nombreEu(base) : null),
              unidad: i.unidad || base?.unidad || 'ud', seccion: i.seccion || base?.seccion || 'Otros' };
            ingNuevos.push(ing);
          }
          usados.set(ing.id, (usados.get(ing.id) || 0) + i.cantidad);
        }
        for (const [ingrediente_id, cantidad] of usados) relaciones.push({ plato_id: plato.id, ingrediente_id, cantidad });
      }
      await store.insert('ingredientes', ingNuevos);
      await store.insert('platos', platosN);
      await store.insert('plato_ingredientes', relaciones);
      toast(t('importadoOk', { n: platosN.length }));
      location.hash = '#platos';
    });
  };
}

function vistaPlatos(el) {
  el.innerHTML = `
    <header class="top"><h1>${t('tab.platos')}</h1></header>
    <main>
      <input type="search" id="buscar" placeholder="${t('buscar')}" autocomplete="off">
      ${TIPOS.map(tp => `
      <h3 class="sub">${t('tipos.' + tp)}</h3>
      <ul class="lista-platos" id="l-${tp}"></ul>
      ${tp === 'guarnicion' ? `<a class="boton primario" href="#simple/nuevo" style="margin-top:10px">${t('nuevoSimple')}</a>` : ''}
      <a class="boton" href="#plato/nuevo-${tp}" style="margin-top:10px">${t('nuevo.' + tp)}</a>`).join('')}
      <h3 class="sub">${t('recetario')}</h3>
      <a class="boton" href="#ingredientes">${t('ingTitulo')}</a>
      <a class="boton" href="#importar" style="margin-top:10px">${t('importarRecetario')}</a>
    </main>`;
  const ingDe = p => D().plato_ingredientes.filter(pi => pi.plato_id === p.id)
    .map(pi => D().ingredientes.find(i => i.id === pi.ingrediente_id)).filter(Boolean);
  const pintar = q => {
    const nq = norm(q);
    const items = platosOrdenados().filter(p => !nq || norm(p.nombre).includes(nq) || ingDe(p).some(i => norm(i.nombre).includes(nq) || norm(nombreEu(i)).includes(nq)));
    const html = lista => lista.map(p => `<li><a href="#plato/${p.id}">
        <strong>${esc(p.nombre)}${marcaHC(p)}</strong>
        <small>${esc(ingDe(p).map(nomIng).join(', ') || t('sinIngredientes'))}</small>
      </a></li>`).join('') || `<li class="vacio">${t('noPlatos')}</li>`;
    for (const tp of TIPOS) $(`#l-${tp}`, el).innerHTML = html(items.filter(p => p.tipo === tp));
  };
  $('#buscar', el).oninput = e => pintar(e.target.value);
  pintar('');
}

// ------------------------------------------------------------ Vista: Osagaiak (nombres en los dos idiomas)
function vistaIngredientes(el) {
  const usos = id => D().plato_ingredientes.filter(pi => pi.ingrediente_id === id).length;
  const lista = [...D().ingredientes].sort((a, b) => nomIng(a).localeCompare(nomIng(b), getIdioma()));
  el.innerHTML = `
    <header class="top">
      <a class="volver" href="#platos">‹ ${t('tab.platos')}</a>
      <h1>${t('ingTitulo')}</h1>
    </header>
    <main>
      <p class="ayuda">${t('ingAyuda')}</p>
      <input id="buscar-ing" type="search" placeholder="${t('ingBuscar')}" autocomplete="off">
      <div class="ing-cab"><span>Castellano</span><span>Euskara</span></div>
      <ul class="tarjeta lista-ing">${lista.map(i => `
        <li data-id="${i.id}">
          <input class="ing-es" value="${esc(i.nombre)}" autocomplete="off" aria-label="Castellano">
          <input class="ing-eu${i.nombre_eu ? '' : ' auto'}" value="${esc(nombreEu(i))}" autocomplete="off" aria-label="Euskara">
          <small>${t('ingUsos', { n: usos(i.id) })}${i.nombre_eu ? '' : ' · ' + t('ingAuto')}</small>
        </li>`).join('') || `<li class="vacio">${t('ingVacio')}</li>`}</ul>
      ${lista.length ? `<div class="acciones"><button class="boton primario" id="ing-guardar">${t('guardar')}</button></div>` : ''}
    </main>`;
  $('#buscar-ing', el).oninput = e => {
    const q = norm(e.target.value);
    $$('.lista-ing li[data-id]', el).forEach(li => {
      li.hidden = q && !norm($('.ing-es', li).value).includes(q) && !norm($('.ing-eu', li).value).includes(q);
    });
  };
  $$('.ing-eu', el).forEach(inp => inp.addEventListener('input', () => inp.classList.remove('auto')));
  const btn = $('#ing-guardar', el);
  if (btn) btn.onclick = () => guardando(async () => {
    const cambios = [];
    const vistos = new Map();
    for (const li of $$('.lista-ing li[data-id]', el)) {
      const i = D().ingredientes.find(x => x.id === li.dataset.id);
      const es = mayus($('.ing-es', li).value.trim());
      const eu = mayus($('.ing-eu', li).value.trim());
      if (!es) return toast(t('faltaNombre'));
      if (vistos.has(norm(es))) return toast(t('ingRepetido', { n: es }));
      vistos.set(norm(es), true);
      const patch = {};
      if (es !== i.nombre) patch.nombre = es;
      // Se guarda el euskera si se ha escrito a mano o si cambia lo que se mostraba
      if (eu && eu !== (i.nombre_eu || '') && (i.nombre_eu || eu !== nombreEu(i) || patch.nombre)) patch.nombre_eu = eu;
      if (Object.keys(patch).length) cambios.push([i.id, patch]);
    }
    for (const [id, patch] of cambios) await store.update('ingredientes', id, patch);
    toast(t('ingGuardados', { n: cambios.length }));
    render();
  });
}

// ------------------------------------------------------------ Vista: Editar plato
// Ingredientes de la casa + predefinidos (sin repetir; manda el de la casa)
function catalogoIngredientes() {
  const vistos = new Set(D().ingredientes.flatMap(i => [norm(i.nombre), norm(nombreEu(i))]));
  const base = INGREDIENTES_BASE.filter(([n]) => !vistos.has(norm(n))).map(([nombre, unidad, seccion]) => ({ nombre, unidad, seccion }));
  return [...D().ingredientes, ...base].sort((a, b) => nomIng(a).localeCompare(nomIng(b), getIdioma()));
}

function vistaPlato(el, id) {
  const nuevo = id.startsWith('nuevo');
  const tipoNuevo = TIPOS.find(tp => id === `nuevo-${tp}`) || 'segundo';
  const plato = nuevo ? { id: uuid(), nombre: '', raciones: 4, tipo: tipoNuevo } : D().platos.find(p => p.id === id);
  if (!plato) { location.hash = '#platos'; return; }
  const filas = nuevo ? [] : D().plato_ingredientes.filter(pi => pi.plato_id === plato.id).map(pi => {
    const i = D().ingredientes.find(x => x.id === pi.ingrediente_id);
    return { nombre: nomIng(i), cantidad: pi.cantidad, unidad: i.unidad, seccion: i.seccion };
  });

  el.innerHTML = `
    <header class="top">
      <a class="volver" href="#platos">‹ ${t('tab.platos')}</a>
      <h1>${nuevo ? t('nuevoPlato') : t('editarPlato')}</h1>
    </header>
    <main>
      <section class="tarjeta">
        <label class="campo"><span>${t('nombre')}</span>
          <input id="nombre" value="${esc(plato.nombre)}" placeholder="${t('nombreEj')}" autocomplete="off"></label>
        <label class="campo"><span>${t('cantidadesPara')}</span>
          <span class="con-sufijo"><input id="raciones" type="number" min="1" step="1" inputmode="numeric" value="${plato.raciones}"> ${t('raciones')}</span></label>
        <label class="fila"><span class="etq">${t('tipo')}</span>
          <select id="tipo">
            ${TIPOS.map(tp => `<option value="${tp}" ${plato.tipo === tp ? 'selected' : ''}>${t('tipo1.' + tp)}</option>`).join('')}
          </select></label>
        <label class="fila"><span class="etq">🌱 ${t('temporada')}</span>
          <select id="temporada">
            ${[['', 'tempAuto'], ['si', 'tempSi'], ['no', 'tempNo']].map(([v, k]) => `<option value="${v}" ${(plato.temporada || '') === v ? 'selected' : ''}>${t(k)}</option>`).join('')}
          </select></label>
        ${nuevo ? '' : (() => {
          const tp = temporadaDe({ ...plato, temporada: null }, D());
          return tp.estado == null ? '' : `<p class="ayuda">${tp.estado === 'si' ? t('tempAutoSi') : t('tempAutoNo', { l: tp.fuera.join(', ') })}</p>`;
        })()}
        <label class="fila" id="fila-cat" ${plato.tipo === 'guarnicion' ? '' : 'hidden'}><span class="etq">${t('categoria')}</span>
          <select id="categoria"><option value="">—</option>${CATEGORIAS.map(c => `<option value="${c}" ${plato.categoria === c ? 'selected' : ''}>${t('cat.' + c)}</option>`).join('')}</select></label>
      </section>
      <h3 class="sub">${t('ingredientes')}</h3>
      <p class="ayuda">${t('ayudaDespensa')}</p>
      ${nuevo ? '' : `<p class="ayuda">${altoEnHidratos(plato, D()) ? '🍞 ' : ''}${t('hidratosEstimados', { n: Math.round(hidratosPorPersona(plato, D())) })}</p>`}
      <div id="filas"></div>
      <button class="boton" id="anadir">${t('anadirIngrediente')}</button>
      <h3 class="sub">${t('receta')}</h3>
      <textarea id="receta" rows="8" placeholder="${t('recetaEj')}">${esc(plato.receta || '')}</textarea>
      <datalist id="dl-ing">${opcionesIng()}</datalist>
      <div class="acciones">
        <button class="boton primario" id="guardar">${t('guardar')}</button>
        ${nuevo ? '' : `<button class="boton peligro" id="borrar">${t('borrarPlato')}</button>`}
      </div>
    </main>`;

  const cont = $('#filas', el);
  const addFila = (f = { nombre: '', cantidad: '', unidad: '', seccion: '' }) => {
    const div = document.createElement('div');
    div.className = 'tarjeta fila-ing';
    div.innerHTML = `
      <div class="l1">
        <input class="i-nombre" list="dl-ing" placeholder="${t('ingrediente')}" value="${esc(f.nombre)}" autocomplete="off">
        <button class="icono quitar" aria-label="${t('quitar')}">✕</button>
      </div>
      <div class="l2">
        <input class="i-cant" type="number" min="0" step="any" inputmode="decimal" placeholder="${t('cantidad')}" value="${f.cantidad}">
        <select class="i-unidad"><option value="" ${f.unidad ? '' : 'selected'}>${t('unidad')}</option>${UNIDADES.map(u => `<option value="${u}" ${u === f.unidad ? 'selected' : ''}>${tUnidad(u)}</option>`).join('')}</select>
        <select class="i-seccion"><option value="" ${f.seccion ? '' : 'selected'}>${t('seccion')}</option>${SECCIONES.map(s => `<option value="${s}" ${s === f.seccion ? 'selected' : ''}>${tSeccion(s)}</option>`).join('')}</select>
      </div>`;
    // Si el ingrediente ya existe, rellenar unidad y sección
    $('.i-nombre', div).addEventListener('change', e => {
      const ex = buscarIngrediente(catalogoIngredientes(), e.target.value);
      if (ex) { $('.i-unidad', div).value = ex.unidad; $('.i-seccion', div).value = ex.seccion; }
    });
    $('.quitar', div).onclick = () => div.remove();
    cont.append(div);
    return div;
  };
  filas.forEach(addFila);
  if (nuevo) addFila();
  $('#anadir', el).onclick = () => $('.i-nombre', addFila()).focus();
  $('#tipo', el).onchange = e => { $('#fila-cat', el).hidden = e.target.value !== 'guarnicion'; };


  $('#guardar', el).onclick = () => guardando(async () => {
    const nombre = $('#nombre', el).value.trim();
    const raciones = Number($('#raciones', el).value);
    if (!nombre) return toast(t('faltaNombre'));
    if (!(raciones > 0)) return toast(t('racionesMal'));

    // Leer filas y agrupar repetidos
    const leidas = new Map();
    for (const div of $$('.fila-ing', cont)) {
      const n = $('.i-nombre', div).value.trim();
      const c = Number(String($('.i-cant', div).value).replace(',', '.'));
      if (!n) continue;
      if (!(c > 0)) return toast(t('faltaCantidad', { n }));
      const unidad = $('.i-unidad', div).value;
      if (!unidad) return toast(t('faltaUnidad', { n }));
      const ex = buscarIngrediente(D().ingredientes, n);
      const k = ex ? ex.id : norm(n);
      const prev = leidas.get(k);
      leidas.set(k, { nombre: n, cantidad: (prev?.cantidad || 0) + c, unidad, seccion: $('.i-seccion', div).value || 'Otros' });
    }

    // Crear o actualizar ingredientes del catálogo
    const relaciones = [];
    const nuevos = [];
    const catalogo = catalogoIngredientes();
    for (const f of leidas.values()) {
      let ing = buscarIngrediente(D().ingredientes, f.nombre) || buscarIngrediente(nuevos, f.nombre);
      if (!ing) {
        ing = ingredienteNuevo(f.nombre, buscarIngrediente(catalogo, f.nombre), f.unidad, f.seccion);
        nuevos.push(ing);
      } else if (ing.unidad !== f.unidad || ing.seccion !== f.seccion) {
        await store.update('ingredientes', ing.id, { unidad: f.unidad, seccion: f.seccion });
      }
      relaciones.push({ plato_id: plato.id, ingrediente_id: ing.id, cantidad: f.cantidad });
    }
    await store.insert('ingredientes', nuevos);
    const tipo = $('#tipo', el).value;
    const receta = $('#receta', el).value.trim() || null;
    const categoria = tipo === 'guarnicion' ? ($('#categoria', el).value || null) : null;
    const temporada = $('#temporada', el).value || null;
    if (nuevo) await store.insert('platos', [{ id: plato.id, nombre, raciones, tipo, receta, categoria, temporada }]);
    else await store.update('platos', plato.id, { nombre, raciones, tipo, receta, categoria, temporada });
    await store.remove('plato_ingredientes', { plato_id: plato.id });
    await store.insert('plato_ingredientes', relaciones);
    toast(t('platoGuardado'));
    location.hash = '#platos';
  });

  if (!nuevo) $('#borrar', el).onclick = () => guardando(async () => {
    const usos = D().menu.filter(m => m.plato_id === plato.id).length;
    const aviso = usos ? t('avisoUsos', { n: usos }) : '';
    if (!confirm(t('confirmBorrar', { n: plato.nombre }) + aviso)) return;
    await store.remove('platos', { id: plato.id });
    location.hash = '#platos';
  });
}

// ------------------------------------------------------------ Vista: Lista de la compra
function calcularLista() {
  const n = comensales();
  const tot = new Map(); // ingrediente_id -> { ing, cantidad, platos:Set }
  for (const m of D().menu.filter(x => x.semana === semana)) {
    const p = D().platos.find(x => x.id === m.plato_id);
    if (!p) continue;
    for (const pi of D().plato_ingredientes.filter(x => x.plato_id === p.id)) {
      const ing = D().ingredientes.find(i => i.id === pi.ingrediente_id);
      if (!ing) continue;
      const e = tot.get(ing.id) || { ing, cantidad: 0, platos: new Set() };
      e.cantidad += pi.cantidad * n * (Number(m.racion) || 1) / p.raciones;
      e.platos.add(p.nombre);
      tot.set(ing.id, e);
    }
  }
  const grupos = new Map();
  for (const e of tot.values()) {
    const s = SECCIONES.includes(e.ing.seccion) ? e.ing.seccion : 'Otros';
    if (!grupos.has(s)) grupos.set(s, []);
    grupos.get(s).push(e);
  }
  return SECCIONES.filter(s => grupos.has(s))
    .map(s => [s, grupos.get(s).sort((a, b) => nomIng(a.ing).localeCompare(nomIng(b.ing), getIdioma()))]);
}

function vistaLista(el) {
  const ckKey = `ms.check.${semana}`;
  const marcados = new Set(JSON.parse(localStorage.getItem(ckKey) || '[]'));
  const guardarMarcados = () => localStorage.setItem(ckKey, JSON.stringify([...marcados]));
  const ocultar = localStorage.getItem('ms.ocultar') === '1';
  const grupos = calcularLista();
  const extras = D().lista_extras.filter(x => x.semana === semana);
  const comidas = D().menu.filter(m => m.semana === semana).length;

  const item = (id, nombre, cantidad, detalle) => `
    <li class="item ${marcados.has(id) ? 'hecho' : ''}" data-id="${id}">
      <span class="check"></span>
      <span class="txt"><span class="nom">${esc(nombre)}</span>${detalle ? `<small>${esc(detalle)}</small>` : ''}</span>
      ${cantidad ? `<span class="cant">${cantidad}</span>` : ''}
    </li>`;

  el.innerHTML = `
    ${cabeceraSemana(t('listaCompra'))}
    <main class="${ocultar ? 'ocultar-hechos' : ''}">
      <p class="resumen">${t('resumen', { c: comidas, n: num(comensales()) })}
        <a href="#ajustes">${t('cambiar')}</a></p>
      ${grupos.length ? '' : `<p class="vacio tarjeta">${t('listaVacia')}</p>`}
      ${grupos.map(([s, items]) => `
        <section class="grupo">
          <h3>${esc(tSeccion(s))}</h3>
          <ul class="tarjeta">${items.map(e => item(e.ing.id, nomIng(e.ing), fmtCantidad(e.cantidad, e.ing.unidad), [...e.platos].join(', '))).join('')}</ul>
        </section>`).join('')}
      <section class="grupo">
        <h3>${t('anadidoMano')}</h3>
        <ul class="tarjeta" id="extras">
          ${extras.map(x => item(x.id, x.texto, '', '').replace('</li>', `<button class="icono quitar" data-quitar="${x.id}" aria-label="${t('quitar')}">✕</button></li>`)).join('')}
          <li class="nuevo-extra"><form id="f-extra"><input id="extra" placeholder="${t('extraEj')}" autocomplete="off"><button class="icono" aria-label="${t('anadir')}">＋</button></form></li>
        </ul>
      </section>
      <div class="acciones">
        <button class="boton primario" id="compartir">${t('compartirLista')}</button>
        <button class="boton" id="ocultar">${ocultar ? t('mostrarCogido') : t('ocultarCogido')}</button>
        <button class="boton" id="desmarcar">${t('desmarcar')}</button>
      </div>
    </main>`;

  $$('.item', el).forEach(li => li.addEventListener('click', e => {
    if (e.target.closest('[data-quitar]')) return;
    const id = li.dataset.id;
    marcados.has(id) ? marcados.delete(id) : marcados.add(id);
    li.classList.toggle('hecho');
    guardarMarcados();
  }));
  $$('[data-quitar]', el).forEach(b => b.onclick = () => guardando(async () => {
    await store.remove('lista_extras', { id: b.dataset.quitar });
    render();
  }));
  $('#f-extra', el).onsubmit = e => {
    e.preventDefault();
    const texto = $('#extra', el).value.trim();
    if (!texto) return;
    guardando(async () => {
      await store.insert('lista_extras', [{ id: uuid(), semana, texto }]);
      render();
      $('#extra').focus();
    });
  };
  $('#ocultar', el).onclick = () => { localStorage.setItem('ms.ocultar', ocultar ? '0' : '1'); render(); };
  $('#desmarcar', el).onclick = () => { localStorage.removeItem(ckKey); render(); };
  $('#compartir', el).onclick = async () => {
    const lineas = [t('compraSemana', { s: fmtSemana(semana) })];
    for (const [s, items] of grupos) {
      const pend = items.filter(e => !marcados.has(e.ing.id));
      if (!pend.length) continue;
      lineas.push('', `*${tSeccion(s)}*`, ...pend.map(e => `• ${nomIng(e.ing)} — ${fmtCantidad(e.cantidad, e.ing.unidad)}`));
    }
    const pendExtras = extras.filter(x => !marcados.has(x.id));
    if (pendExtras.length) lineas.push('', `*${tSeccion('Otros')}*`, ...pendExtras.map(x => `• ${x.texto}`));
    const text = lineas.join('\n');
    try {
      if (navigator.share) await navigator.share({ text });
      else { await navigator.clipboard.writeText(text); toast(t('listaCopiada')); }
    } catch (e) { if (e.name !== 'AbortError') toast(t('noCompartir')); }
  };
  enlazarSemana(el);
}

// ------------------------------------------------------------ Vista: Ajustes
function vistaAjustes(el) {
  const conectado = store.tipo === 'supabase';
  el.innerHTML = `
    <header class="top"><h1>${t('tab.ajustes')}</h1></header>
    <main>
      <h3 class="sub">${t('cuenta')}</h3>
      <section class="tarjeta">
        ${conectado
          ? `<p>${t('conectadoComo', { e: esc(cfg.session?.email) })}</p>
             <button class="boton" id="desconectar">${t('desconectar')}</button>`
          : `<p>${t('soloDispositivo')}</p>
             <label class="campo"><span>${t('email')}</span><input id="sb-email" type="email" autocomplete="username" autocapitalize="off"></label>
             <label class="campo"><span>${t('contrasena')}</span><input id="sb-pass" type="password" autocomplete="current-password"></label>
             <button class="boton primario" id="conectar">${t('conectar')}</button>
             <button class="boton" id="registrar">${t('crearCuenta')}</button>
             <details class="avanzado"><summary>${t('avanzado')}</summary>
               <label class="campo"><span>${t('urlProyecto')}</span><input id="sb-url" placeholder="https://xxxx.supabase.co" value="${esc(cfg.sbUrl)}" autocapitalize="off" autocomplete="off"></label>
               <label class="campo"><span>${t('clavePublica')}</span><input id="sb-key" value="${esc(cfg.sbKey)}" autocapitalize="off" autocomplete="off"></label>
             </details>`}
      </section>

      ${conectado ? seccionMiembros() : `<h3 class="sub">${t('miembros')}</h3>
      <section class="tarjeta"><p class="ayuda">${t('miembrosSinSesion')}</p></section>`}

      <h3 class="sub">${t('idioma')}</h3>
      <section class="tarjeta">
        <label class="fila"><span class="etq">${t('idioma')}</span><select id="idioma">${Object.entries(IDIOMAS).map(([k, v]) => `<option value="${k}" ${k === getIdioma() ? 'selected' : ''}>${v}</option>`).join('')}</select></label>
      </section>

      <h3 class="sub">${t('enCasa')}</h3>
      <section class="tarjeta">
        <label class="fila"><span class="etq">${t('adultos')}</span><input id="adultos" type="number" min="0" step="1" inputmode="numeric" value="${cfg.adultos}"></label>
        <label class="fila"><span class="etq">${t('ninos')}</span><input id="ninos" type="number" min="0" step="1" inputmode="numeric" value="${cfg.ninos}"></label>
        <label class="fila"><span class="etq">${t('ninoComeComo')}</span><span class="con-sufijo"><input id="factor" type="number" min="0" max="1.5" step="0.05" inputmode="decimal" value="${cfg.factorNino}"> ${t('adultosSufijo')}</span></label>
        <p class="ayuda">${t('total', { n: num(comensales()) })}</p>
      </section>

      <h3 class="sub">${t('minimosTitulo')}</h3>
      <section class="tarjeta">
        ${[['hc', '🍞'], ['verdura', '🥦'], ['proteina', '🍗']].map(([k, ic]) => `
        <label class="fila"><span class="etq">${ic} ${t('nut.' + k)}</span>
          <span class="con-sufijo"><input data-minimo="${k}" type="number" min="0" step="5" inputmode="numeric" value="${cfg.minimos[k]}"> g</span></label>`).join('')}
        <p class="ayuda">${t('minimosAyuda')}</p>
        <button class="boton" id="minimos-def">${t('valoresDefecto')}</button>
      </section>

      <h3 class="sub">${t('copiaSeguridad')}</h3>
      <section class="tarjeta">
        <button class="boton" id="exportar">${t('descargarCopia')}</button>
        ${conectado ? '' : `<label class="boton">${t('restaurarCopia')}<input type="file" id="importar" accept="application/json" hidden></label>`}
      </section>

      <h3 class="sub">${t('instalar')}</h3>
      <section class="tarjeta"><p class="ayuda">${t('instalarAyuda')}</p></section>
    </main>`;

  const actualizar = () => {
    cfg.adultos = Math.max(0, Number($('#adultos', el).value) || 0);
    cfg.ninos = Math.max(0, Number($('#ninos', el).value) || 0);
    cfg.factorNino = Math.max(0, Number(String($('#factor', el).value).replace(',', '.')) || 0);
    guardarCfg();
    $('#total', el).textContent = num(comensales());
  };
  ['#adultos', '#ninos', '#factor'].forEach(s => $(s, el).oninput = actualizar);
  $$('[data-minimo]', el).forEach(i => i.oninput = () => {
    cfg.minimos[i.dataset.minimo] = Math.max(0, Number(i.value) || 0);
    guardarCfg();
  });
  $('#minimos-def', el).onclick = () => { cfg.minimos = { ...MINIMOS_DIA }; guardarCfg(); render(); };
  $('#idioma', el).onchange = e => { setIdioma(e.target.value); render(); };

  if (conectado) {
    enlazarMiembros(el);
    $('#desconectar', el).onclick = async () => {
      if (!confirm(t('confirmDesconectar'))) return;
      cfg.session = null; guardarCfg();
      store = new LocalStore(); await store.load();
      render();
    };
  } else {
    const conectar = async nuevo => {
      const url = $('#sb-url', el).value.trim(), key = $('#sb-key', el).value.trim();
      const email = $('#sb-email', el).value.trim(), pass = $('#sb-pass', el).value;
      if (!url || !key) return toast(t('faltaUrlClave'));
      if (!email || pass.length < 6) return toast(t('rellenaEmailPass'));
      const btn = $(nuevo ? '#registrar' : '#conectar', el);
      const txt = btn.textContent;
      btn.disabled = true; btn.textContent = t('conectando');
      try {
        const session = nuevo
          ? await SupabaseStore.signup(url, key, email, pass)
          : await SupabaseStore.login(url, key, email, pass);
        if (!session) { toast(t('confirmaEmailLogin')); btn.disabled = false; btn.textContent = txt; return; }
        Object.assign(cfg, { sbUrl: url, sbKey: key, session }); guardarCfg();
        const remoto = new SupabaseStore(cfg, ses => { cfg.session = ses; guardarCfg(); });
        const pendiente = localStorage.getItem(INV_KEY);
        if (pendiente) {
          try { await remoto.rpc('aceptar_invitacion', { p_codigo: pendiente }); toast(t('unidoOk')); }
          catch (e) { toast(errorTxt(e)); }
          localStorage.removeItem(INV_KEY);
        }
        await remoto.load();
        if (!pendiente && remoto.vacia && !store.vacia &&
            confirm(t('confirmSubir'))) {
          await remoto.replaceAll(store.data);
        }
        store = remoto;
        toast(t('conectado'));
        render();
      } catch (e) {
        toast(t('noConectar', { m: e.message }));
        btn.disabled = false; btn.textContent = txt;
      }
    };
    $('#conectar', el).onclick = () => conectar(false);
    $('#registrar', el).onclick = () => conectar(true);
    $('#importar', el).onchange = async e => {
      const f = e.target.files[0];
      if (!f) return;
      try {
        const data = JSON.parse(await f.text());
        if (!Array.isArray(data.platos)) throw new Error(t('formatoMal'));
        if (!confirm(t('confirmRestaurar'))) return;
        await store.replaceAll(data);
        toast(t('copiaRestaurada'));
        render();
      } catch (err) { toast(t('noLeerCopia', { m: err.message })); }
    };
  }
  $('#exportar', el).onclick = () => {
    const blob = new Blob([JSON.stringify(store.data, null, 2)], { type: 'application/json' });
    const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(blob), download: `menu-semanal-${iso(new Date())}.json` });
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  };
}

// ------------------------------------------------------------ Miembros de casa
const INV_KEY = 'ms.invitacion';
const errorTxt = e => {
  if (!/INVITACION_NO_VALIDA/.test(e.message)) return e.message;
  localStorage.removeItem(INV_KEY);
  return t('invitacionNoValida');
};

function seccionMiembros() {
  if (store.miembros == null) {
    return `<h3 class="sub">${t('miembros')}</h3>
      <section class="tarjeta"><p class="ayuda">${t('faltaSqlHogares')}</p></section>`;
  }
  const yo = cfg.session?.email;
  return `
    <h3 class="sub">${t('miembros')}</h3>
    <section class="tarjeta">
      <ul class="miembros">
        ${store.miembros.map(m => `<li><span>👤 ${esc(m.email || '?')}${m.email === yo ? ` <small>(${t('tu')})</small>` : ''}</span>
          ${m.email === yo ? '' : `<button class="icono quitar" data-quitar-miembro="${m.user_id}" aria-label="${t('quitar')}">✕</button>`}</li>`).join('')}
      </ul>
      <div id="invitacion"></div>
      <button class="boton primario" id="invitar">${t('invitar')}</button>
      <p class="ayuda">${t('invitarAyuda')}</p>
    </section>
    <h3 class="sub">${t('tienesInvitacion')}</h3>
    <section class="tarjeta">
      <p class="ayuda">${t('pegarInvitacionAyuda')}</p>
      <input id="pegar-inv" placeholder="https://…#unirse/…" autocapitalize="off" autocomplete="off">
      <button class="boton" id="usar-inv" style="margin-top:10px">${t('unirseBoton')}</button>
    </section>`;
}

function enlazarMiembros(el) {
  if (store.miembros == null) return;
  $('#usar-inv', el).onclick = () => {
    const v = $('#pegar-inv', el).value.trim();
    const codigo = (v.match(/unirse\/([0-9a-f]+)/i) || v.match(/^([0-9a-f]{16,})$/i) || [])[1];
    if (!codigo) return toast(t('invitacionNoValida'));
    location.hash = `#unirse/${codigo}`;
  };
  $('#invitar', el).onclick = async () => {
    const btn = $('#invitar', el);
    btn.disabled = true;
    try {
      const codigo = await store.rpc('crear_invitacion');
      const enlace = `${location.origin}${location.pathname}#unirse/${codigo}`;
      const texto = t('mensajeInvitacion', { url: enlace });
      $('#invitacion', el).innerHTML = `
        <p class="ayuda">${t('invitacionLista')}</p>
        <a class="boton whatsapp" href="https://wa.me/?text=${encodeURIComponent(texto)}" target="_blank" rel="noopener">${t('enviarWhatsApp')}</a>
        <button class="boton" id="copiar-inv">${t('copiarEnlace')}</button>`;
      btn.remove();
      $('#copiar-inv', el).onclick = async () => {
        try { await navigator.clipboard.writeText(enlace); toast(t('enlaceCopiado')); } catch { prompt('', enlace); }
      };
    } catch (e) {
      toast(errorTxt(e));
      btn.disabled = false;
    }
  };
  $$('[data-quitar-miembro]', el).forEach(b => b.onclick = () => guardando(async () => {
    const m = store.miembros.find(x => x.user_id === b.dataset.quitarMiembro);
    if (!confirm(t('confirmQuitarMiembro', { e: m?.email || '?' }))) return;
    await store._req('DELETE', `miembros?user_id=eq.${m.user_id}`);
    store.miembros = store.miembros.filter(x => x !== m);
    render();
  }));
}

// ------------------------------------------------------------ Vista: Unirse a una casa (enlace de invitación)
function vistaUnirse(el, codigo) {
  // Se guarda por si la cuenta se crea o se inicia desde Ajustes
  if (codigo) localStorage.setItem(INV_KEY, codigo);
  const conectado = store.tipo === 'supabase';
  el.innerHTML = `
    <header class="top"><h1>${t('unirseTitulo')}</h1></header>
    <main>
      <section class="tarjeta">
        ${conectado
          ? `<p>${t('unirseConectado', { e: esc(cfg.session?.email) })}</p>
             <button class="boton primario" id="unirse">${t('unirseBoton')}</button>`
          : `<p>${t('unirseNuevo')}</p>
             <label class="campo"><span>${t('email')}</span><input id="u-email" type="email" autocomplete="username" autocapitalize="off"></label>
             <label class="campo"><span>${t('contrasena')}</span><input id="u-pass" type="password" autocomplete="new-password"></label>
             <p class="ayuda">${t('contrasenaAyuda')}</p>
             <button class="boton primario" id="crear">${t('crearCuentaUnirse')}</button>
             <button class="boton" id="entrar">${t('entrarUnirse')}</button>`}
        <p class="ayuda" id="u-msg"></p>
      </section>
    </main>`;

  const unirse = async remoto => {
    await remoto.rpc('aceptar_invitacion', { p_codigo: codigo });
    localStorage.removeItem(INV_KEY);
    await remoto.load();
    store = remoto;
    toast(t('unidoOk'));
    location.hash = '#menu';
  };
  const botones = on => $$('#unirse, #crear, #entrar', el).forEach(b => { b.disabled = !on; });

  if (conectado) {
    $('#unirse', el).onclick = async () => {
      botones(false);
      try { await unirse(store); } catch (e) { toast(errorTxt(e)); botones(true); }
    };
    return;
  }
  const entrar = async nuevo => {
    const email = $('#u-email', el).value.trim(), pass = $('#u-pass', el).value;
    if (!email || pass.length < 6) return toast(t('rellenaEmailPass'));
    botones(false);
    try {
      const session = nuevo
        ? await SupabaseStore.signup(cfg.sbUrl, cfg.sbKey, email, pass)
        : await SupabaseStore.login(cfg.sbUrl, cfg.sbKey, email, pass);
      if (!session) {
        $('#u-msg', el).textContent = t('confirmaEmail');
        botones(true);
        return;
      }
      cfg.session = session; guardarCfg();
      const remoto = new SupabaseStore(cfg, ses => { cfg.session = ses; guardarCfg(); });
      try { await unirse(remoto); } catch (e) {
        // La sesión ya está iniciada aunque la invitación falle
        toast(errorTxt(e));
        await remoto.load().catch(() => {});
        store = remoto;
        render();
      }
    } catch (e) {
      toast(errorTxt(e));
      botones(true);
    }
  };
  $('#crear', el).onclick = () => entrar(true);
  $('#entrar', el).onclick = () => entrar(false);
}

// ------------------------------------------------------------ Actualizar datos
// Desliza hacia abajo desde arriba del todo para recargar, y al volver a la app
let recargando = false;
async function recargar(aviso) {
  if (recargando || store.tipo !== 'supabase') return;
  recargando = true;
  const ptr = $('#ptr');
  if (aviso) { ptr.textContent = t('actualizando'); ptr.classList.add('visible'); }
  try {
    await store.load();
    // No repintar si se está escribiendo en un formulario
    const activo = document.activeElement;
    if (!activo || !['INPUT', 'TEXTAREA'].includes(activo.tagName)) render();
  } catch (e) {
    if (aviso) toast(t('sinConexion', { m: e.message }));
  } finally {
    recargando = false;
    ptr.classList.remove('visible');
  }
}
function tirarParaRecargar() {
  const ptr = document.createElement('div');
  ptr.id = 'ptr';
  document.body.append(ptr);
  let y0 = null;
  addEventListener('touchstart', e => { y0 = scrollY <= 0 && !recargando ? e.touches[0].clientY : null; }, { passive: true });
  addEventListener('touchmove', e => {
    if (y0 == null || store.tipo !== 'supabase') return;
    const dy = e.touches[0].clientY - y0;
    ptr.textContent = t('soltarActualizar');
    ptr.classList.toggle('visible', dy > 70);
  }, { passive: true });
  addEventListener('touchend', e => {
    if (y0 == null) return;
    const dy = e.changedTouches[0].clientY - y0;
    y0 = null;
    if (dy > 70 && scrollY <= 0) recargar(true); else ptr.classList.remove('visible');
  });
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') recargar(false); });
}

// ------------------------------------------------------------ Arranque
(async () => {
  await iniciarStore();
  render();
  tirarParaRecargar();
  // En las pantallas de platos, al tocar un campo se selecciona todo su texto para reescribirlo
  document.addEventListener('focusin', e => {
    const r = location.hash.split('/')[0];
    if ((r === '#plato' || r === '#simple' || r === '#ingredientes') && e.target.matches('input:not([type=search]):not([type=email]):not([type=password])')) {
      setTimeout(() => e.target.select(), 0);
    }
  });
  if ('serviceWorker' in navigator && location.protocol !== 'file:') {
    // Buscar versión nueva al abrir la app y cada vez que vuelve a primer plano,
    // y recargar automáticamente cuando se instala.
    const habia = !!navigator.serviceWorker.controller;
    navigator.serviceWorker.addEventListener('controllerchange', () => { if (habia) location.reload(); });
    navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' }).then(reg => {
      reg.update().catch(() => {});
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible') reg.update().catch(() => {});
      });
    }).catch(() => {});
  }
})();
