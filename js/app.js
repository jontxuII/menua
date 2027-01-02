import { LocalStore, SupabaseStore, uuid } from './store.js';
import { dibujoDe } from './dibujos.js';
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
// 'gusto' = sin cantidad (especias, sal…): no cuenta en la lista y va a la despensa
// 'cda'/'cdta' = cucharada/cucharadita: medidas de receta; como 'gusto', no van a la lista (despensa)
const UNIDADES = ['g', 'ml', 'ud', 'cda', 'cdta', 'gusto'];
const sinCompra = u => u === 'gusto' || u === 'cda' || u === 'cdta';
// Medios: 0,5 → ½, 1,5 → 1½
const fmtMedio = q => { const r = Math.max(0.5, Math.round(q * 2) / 2), e = Math.floor(r); return r - e ? (e ? `${e}½` : '½') : String(e); };
// Cantidad para la receta (ficha, modo cocina, imagen): g/ml a 5, unidades y cucharadas a medios
function fmtReceta(q, u) {
  if (u === 'gusto') return t('alGusto');
  if (u === 'ud' || u === 'cda' || u === 'cdta') return `${fmtMedio(q)} ${tUnidad(u, q)}`;
  const v = Math.max(5, Math.round(q / 5) * 5);
  return v >= 1000 ? `${num(v / 1000)} ${u === 'g' ? 'kg' : 'l'}` : `${v} ${u}`;
}
const COMIDAS = ['comida', 'cena'];
const TIPOS = ['primero', 'segundo', 'guarnicion', 'postre'];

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
const mes = d => t('meses')[d.getMonth()];
function fmtSemana(s) {
  const a = fecha(s), b = fecha(addDias(s, 6));
  return a.getMonth() === b.getMonth()
    ? `${a.getDate()} – ${b.getDate()} ${mes(b)}`
    : `${a.getDate()} ${mes(a)} – ${b.getDate()} ${mes(b)}`;
}

function fmtCantidad(q, u) {
  if (u === 'gusto') return t('alGusto');
  if (u === 'cda' || u === 'cdta') return `${fmtMedio(q)} ${tUnidad(u, q)}`;
  if (u === 'ud') return `${Math.ceil(q - 1e-9)} ${tUnidad('ud')}`;
  const v = Math.ceil(q / 10 - 1e-9) * 10; // redondeo hacia arriba a 10 g/ml
  if (v >= 1000) return `${num(v / 1000)} ${u === 'g' ? 'kg' : 'l'}`;
  return `${v} ${u}`;
}

// Aviso abajo. Con `deshacer` lleva un botón «Desegin» y dura más.
function toast(msg, deshacer = null) {
  const el = $('#toast');
  el.textContent = msg;
  el.classList.toggle('con-boton', !!deshacer);
  if (deshacer) {
    const b = document.createElement('button');
    b.textContent = t('deshacer');
    b.onclick = () => { cerrarToast(); deshacer(); };
    el.append(b);
  }
  el.classList.add('show');
  clearTimeout(toast._t);
  toast._t = setTimeout(cerrarToast, deshacer ? 7000 : 2600);
}
function cerrarToast() {
  clearTimeout(toast._t);
  $('#toast').classList.remove('show');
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
let semana = lunesHoy(); // Menua se abre siempre en la semana de hoy
let editandoMenu = false;
let copiaMenu = null; // menú tal como estaba al pulsar Aldatu (para Ezeztatu) // Menú: vista simple (false) o editable (true)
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

let ocupado = 0; // guardados en curso
async function guardando(fn) {
  ocupado++;
  // Tras otro cambio ya no se puede deshacer el anterior
  if ($('#toast.con-boton.show')) cerrarToast();
  try { await fn(); }
  catch (e) { console.error(e); toast(t('noGuardar', { m: e.message })); }
  finally { ocupado--; }
}

// ------------------------------------------------------------ Tema (se guarda en cada dispositivo)
// '' = el de siempre; 'nevera' = Nevera; 'mesa' = Mesa puesta; 'colores' = Colores. Los estilos están en css/temas.css.
const TEMAS = ['', 'nevera', 'mesa', 'colores'];
const tema = () => document.documentElement.dataset.tema || '';
const unDia = () => ['mesa', 'colores'].includes(tema()); // Menua con un solo día abierto; en los demás se ven los siete
const conDibujo = () => ['mesa', 'nevera'].includes(tema()); // recetas y listas de platos con el plato dibujado
function aplicarTema(x) {
  if (x) document.documentElement.dataset.tema = x; else delete document.documentElement.dataset.tema;
  localStorage.setItem('ms.tema', x);
  $('meta[name="theme-color"]').content = { nevera: '#9fd4cd', mesa: '#cf2a22', colores: '#231942' }[x] || '#2f9e44';
}
// Los emojis de los botones solo salen en el tema de siempre
const emo = x => tema() ? '' : `${x} `;
const SVG_TEMA = {
  hc: '<path d="M5 11C2 9 3.500 4.500 8 4.500h8c4.500 0 6 4.500 3 6.500v8.500H5z" fill="#f0b45a" stroke="#8a5212"/>',
  verdura: '<path d="M12 21v-7M12 17l4-3" stroke="#2c6b2a"/><path d="M6 14a4 4 0 0 1-.5-7.500A4.500 4.500 0 0 1 12 4a4.500 4.500 0 0 1 6.500 2.500A4 4 0 0 1 18 14z" fill="#58ad45" stroke="#2c6b2a"/>',
  proteina: '<path d="M9 15L4.500 19.500M3.500 17.500l3 3" stroke="#8a3b1c"/><path d="M9 15c-3-4 0-11 6-11 5 0 7 5 4.500 8.500C17 16 12 17.500 9 15z" fill="#d9713c" stroke="#8a3b1c"/>',
  casa: '<path d="M4 11l8-7 8 7v9H4zM10 20v-5h4v5" stroke="currentColor"/>',
};
const icoTema = (k, emoji) => tema() ? `<svg class="ico-t" viewBox="0 0 24 24" width="20" height="20" fill="none" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${SVG_TEMA[k]}</svg>` : emoji;
const ICO_NUT = k => icoTema(k, { hc: '🍞', verdura: '🥦', proteina: '🍗' }[k]);

// Plato dibujado (Mesa puesta). Si el plato tiene foto, ponerFotos la pone en su lugar.
function imgPlato(p) {
  const ings = D().plato_ingredientes.filter(x => x.plato_id === p.id).sort((a, b) => b.cantidad - a.cantidad)
    .map(x => D().ingredientes.find(i => i.id === x.ingrediente_id)?.nombre).filter(Boolean);
  return `<img class="dib" src="img/platos/${dibujoDe(p, ings)}.svg" alt="" data-foto="${p.id}" loading="lazy">`;
}
let ojoFotos = null; // las fotos se piden cuando su plato entra en la pantalla
async function ponerFotos(el) {
  if (!conDibujo()) return;
  const con = await store.conFoto().catch(() => new Set());
  if (!con.size) return;
  ojoFotos ||= new IntersectionObserver(vistos => vistos.forEach(async ({ target: img, isIntersecting }) => {
    if (!isIntersecting) return;
    ojoFotos.unobserve(img);
    const f = await store.foto(img.dataset.foto).catch(() => null);
    if (f) { img.src = f; img.classList.add('foto'); }
  }), { rootMargin: '200px' });
  $$('img[data-foto]:not(.foto)', el).forEach(img => { if (con.has(img.dataset.foto)) ojoFotos.observe(img); });
}
// Color fijo de cada plato (Colores)
const colorPlato = id => `var(--d${[...String(id)].reduce((a, c) => (a * 31 + c.charCodeAt(0)) % 997, 7) % 7 + 1})`;

// ------------------------------------------------------------ Router
const vistas = { preparado: vistaPreparado, ingredientes: vistaIngredientes, importar: vistaImportar, simple: vistaSimple, menu: vistaMenu, platos: vistaPlatos, plato: vistaPlato, lista: vistaLista, ajustes: vistaAjustes, unirse: vistaUnirse };

let sondeo = null; // lista de la compra compartida: se consulta cada pocos segundos
function render() {
  clearInterval(sondeo); sondeo = null;
  $$('.ficha-capa, .cocina').forEach(x => x.remove()); // hojas abiertas de la pantalla anterior
  const [ruta, arg] = (location.hash.slice(1) || 'menu').split('/');
  const v = vistas[ruta] || vistaMenu;
  $$('nav.tabs a').forEach(a => a.classList.toggle('activo', a.dataset.tab === ({ plato: 'platos', preparado: 'platos', simple: 'platos', importar: 'platos', ingredientes: 'platos', unirse: 'ajustes' }[ruta] || ruta)));
  $$('nav.tabs a').forEach(a => { a.querySelector('b').textContent = t(`tab.${a.dataset.tab}`); });
  document.body.dataset.vista = ruta;
  $('#modo').textContent = store.tipo === 'supabase' ? '☁︎' : '';
  v($('#vista'), arg);
  window.scrollTo(0, 0);
}
const enMenu = () => ['', '#menu'].includes(location.hash);
const indiceHoy = () => (new Date().getDay() + 6) % 7;
let diaSel = indiceHoy(); // día abierto en los temas Mesa puesta y Colores (-1 = todos cerrados)
// Deja un día de Menua arriba del todo, justo debajo de la cabecera
function irADia(i) {
  if (unDia()) {
    if (diaSel !== i) { diaSel = i; vistaMenu($('#vista')); }
    // En Mesa puesta solo se ve ese día; en Colores se baja solo si no cabe en la pantalla
    const d = tema() === 'colores' && $$('#vista .dia')[i];
    if (d && d.getBoundingClientRect().bottom > $('nav.tabs').getBoundingClientRect().top)
      scrollTo(0, scrollY + d.getBoundingClientRect().top - $('header.top').offsetHeight);
    return;
  }
  const dia = $$('#vista .dia')[i];
  if (dia) scrollTo(0, i ? scrollY + dia.getBoundingClientRect().top - $('header.top').offsetHeight - (tema() ? 20 : 12) : 0);
}
function irAHoy() {
  if (enMenu() && semana === lunesHoy()) irADia(indiceHoy());
}
// Al entrar y salir de Aldatu se sigue viendo el mismo día
function renderMismoDia() {
  if (unDia()) { render(); if (diaSel >= 0) irADia(diaSel); return; }
  const borde = $('header.top').getBoundingClientRect().bottom;
  const i = $$('#vista .dia').findIndex(d => d.getBoundingClientRect().bottom > borde + 40);
  const arriba = scrollY < 5;
  render();
  if (!arriba) irADia(i < 0 ? 6 : i);
}
window.addEventListener('hashchange', () => { render(); irAHoy(); });

function cabeceraSemana(titulo, boton = '') {
  return `
    <header class="top">
      <div class="tit-fila"><h1>${titulo}</h1>${boton}</div>
      <div class="semana">
        <button class="icono" data-sem="-1" aria-label="${t('semAnterior')}">‹</button>
        <span class="sem-centro"><span>${fmtSemana(semana)}</span>${semana === lunesHoy() ? '' : `<button class="sem-hoy" data-sem-hoy>${t('estaSemana')}</button>`}</span>
        <button class="icono" data-sem="1" aria-label="${t('semSiguiente')}">›</button>
      </div>
    </header>`;
}
function enlazarSemana(el) {
  $$('[data-sem]', el).forEach(b => b.onclick = () => { semana = addDias(semana, 7 * Number(b.dataset.sem)); diaSel = semana === lunesHoy() ? indiceHoy() : tema() === 'mesa' ? 0 : -1; render(); });
  $$('[data-sem-hoy]', el).forEach(b => b.onclick = () => { semana = lunesHoy(); render(); irAHoy(); });
}

const platosOrdenados = () => [...D().platos].sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'));

// Lunes de la semana de hoy y semanas que han pasado desde la última vez que se puso un plato
function lunesHoy() { const h = new Date(); return iso(new Date(h.getFullYear(), h.getMonth(), h.getDate() - ((h.getDay() + 6) % 7))); }
function ultimaVez(platoId, hasta = lunesHoy()) {
  const sems = D().menu.filter(m => m.plato_id === platoId && m.semana < hasta).map(m => m.semana);
  if (!sems.length) return null;
  const ult = sems.sort().at(-1);
  return Math.round((fecha(hasta) - fecha(ult)) / (7 * 864e5));
}
// "Hace mucho que no lo hacemos": platos que ya se han hecho y llevan 4 semanas o más sin salir
const platosOlvidados = () => D().platos.filter(p => p.tipo !== 'guarnicion').map(p => [p, ultimaVez(p.id)])
  .filter(([, w]) => w != null && w >= 4).sort((a, b) => (b[0].favorito - a[0].favorito) || b[1] - a[1]).slice(0, 6);
const txtHace = n => n === 1 ? t('ultimaHace1') : t('ultimaHace', { n });
const estrella = p => p.favorito ? '⭐ ' : '';

// Hoja que sube desde abajo (ficha, elegir semana…). Devuelve la capa y la función para cerrarla.
// pantalla=true: se abre como pantalla completa con botón «atrás» (y el gesto/botón atrás del sistema)
function abrirHoja(html, etiqueta = '', alCerrar = null, pantalla = false) {
  const capa = document.createElement('div');
  capa.className = 'ficha-capa' + (pantalla ? ' pantalla' : '');
  capa.innerHTML = pantalla
    ? `<article class="ficha" role="dialog" aria-modal="true" aria-label="${esc(etiqueta)}">
        <div class="ficha-barra"><button class="atras">‹ ${t('atras')}</button></div><div class="ficha-cuerpo">${html}</div></article>`
    : `<article class="ficha" role="dialog" aria-modal="true" aria-label="${esc(etiqueta)}">
      <button class="icono cerrar" aria-label="${t('cerrar')}">✕</button>${html}</article>`;
  let cerrada = false;
  const quitar = () => {
    if (cerrada) return; cerrada = true;
    removeEventListener('keydown', esc_); removeEventListener('popstate', alVolver);
    capa.classList.remove('abierta'); setTimeout(() => { capa.remove(); alCerrar?.(); }, 220);
  };
  const alVolver = () => quitar();
  // cerrar(): vuelve atrás en el historial si la pantalla añadió una entrada
  const cerrar = () => { if (pantalla && !cerrada && history.state?.ficha) history.back(); else quitar(); };
  const esc_ = e => { if (e.key === 'Escape') cerrar(); };
  if (pantalla) {
    history.pushState({ ficha: true }, '');
    addEventListener('popstate', alVolver);
    $('.atras', capa).onclick = cerrar;
  } else {
    capa.addEventListener('click', e => { if (e.target === capa) cerrar(); });
    $('.cerrar', capa).onclick = cerrar;
  }
  addEventListener('keydown', esc_);
  document.body.append(capa);
  requestAnimationFrame(() => capa.classList.add('abierta'));
  return { capa, cerrar, quitar };
}

// Reduce una foto a JPEG de como mucho 900 px para guardarla
function reducirFoto(file, max = 900) {
  return new Promise((ok, mal) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      const k = Math.min(1, max / Math.max(img.width, img.height));
      const c = document.createElement('canvas');
      c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      URL.revokeObjectURL(url);
      ok(c.toDataURL('image/jpeg', 0.72));
    };
    img.onerror = () => { URL.revokeObjectURL(url); mal(new Error(t('fotoMal'))); };
    img.src = url;
  });
}

// ------------------------------------------------------------ Ficha de un plato (solo lectura)
// Icono del botón que abre la ficha. Para usar un emoji en su lugar: const ICONO_VER = '📖';
const ICONO_VER = `<svg class="ico-ver" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor"
  stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
  <path d="M12 6.5C10 5 7 4.5 3.5 5v13c3.5-.5 6.5 0 8.5 1.5 2-1.5 5-2 8.5-1.5V5C17 4.5 14 5 12 6.5z"/><path d="M12 6.5v13"/></svg>`;
// clave: { semana, dia, comida, orden } del menú si se abre desde un plato del menú.
// Entonces el número de personas que se elija se guarda para esa comida (invitados…).
function verPlato(id, clave = null) {
  const p = D().platos.find(x => x.id === id);
  if (!p) return;
  const enMenu = () => clave && D().menu.find(m => store._match(m, clave));
  let n = Number(enMenu()?.personas) || comensales();
  let cambiado = false;
  const ingsPara = n => D().plato_ingredientes.filter(pi => pi.plato_id === p.id).map(pi => {
    const i = D().ingredientes.find(x => x.id === pi.ingrediente_id);
    return i && { nombre: nomIng(i), cant: fmtReceta(pi.cantidad * n / p.raciones, i.unidad) };
  }).filter(Boolean).sort((a, b) => a.nombre.localeCompare(b.nombre, getIdioma()));
  const listaIngs = n => { const l = ingsPara(n); return l.length
    ? `<ul class="ficha-ings">${l.map(i => `<li><span>${esc(i.nombre)}</span><span>${i.cant}</span></li>`).join('')}</ul>`
    : `<p class="ayuda">${t('sinIngredientes')}</p>`; };
  const pasos = String(p.receta || '').split(/\n+/).map(l => l.replace(/^\s*(\d+[.)-]?|[-•*])\s*/, '').trim()).filter(Boolean);
  const nut = nutrientesPorPersona(p, D());
  const hace = ultimaVez(p.id);
  const { capa, cerrar, quitar } = abrirHoja(`
      <div class="ficha-foto" hidden></div>
      <div class="ficha-cab">${conDibujo() ? `<div class="ficha-plato">${imgPlato(p)}</div>` : ''}
      <p class="ficha-tipo">${t('tipo1.' + p.tipo)}${deTemporada(p, D()) ? ` · 🌱 ${t('deTemporada')}` : ''}</p>
      <h2>${esc(p.nombre)} <button class="fav ${p.favorito ? 'si' : ''}" id="ficha-fav" aria-label="${t('favorito')}" aria-pressed="${!!p.favorito}">${p.favorito ? '★' : '☆'}</button></h2>
      <p class="ficha-nut">${ICO_NUT('hc')} ${Math.round(nut.hc)} g · ${ICO_NUT('verdura')} ${Math.round(nut.verdura)} g · ${ICO_NUT('proteina')} ${Math.round(nut.proteina)} g <small>${t('porPersona')}</small></p></div>
      ${hace != null ? `<p class="ayuda">${hace === 0 ? t('ultimaEstaSemana') : txtHace(hace)}</p>` : ''}
      <h3>${t('ingredientes')}</h3>
      <div class="escala"><span>${t('paraPersonas')}</span>
        <button class="icono" data-escala="-1" aria-label="−">−</button><b id="escala-n">${num(n)}</b>
        <button class="icono" data-escala="1" aria-label="+">＋</button></div>
      ${clave ? `<p class="ayuda" id="escala-ayuda">${t('personasMenuAyuda')}</p>` : ''}
      <div id="ficha-ings">${listaIngs(n)}</div>
      <p class="ayuda">${t('recetaOriginal', { n: num(p.raciones) })}</p>
      ${pasos.length ? `<h3>${t('pasoAPaso')}</h3><ol class="ficha-pasos">${pasos.map(x => `<li>${esc(x)}</li>`).join('')}</ol>` : ''}
      <button class="boton primario" id="ficha-cocina">${emo('👩‍🍳')}${t('modoCocina')}</button>
      <button class="boton" id="ficha-compartir" style="margin-top:10px">${emo('📤')}${t('compartirReceta')}</button>
      <a class="boton" href="#plato/${p.id}" id="ficha-editar" style="margin-top:10px">${t('editarPlato')}</a>`, p.nombre,
    () => { if (cambiado && location.hash.split('/')[0] !== '#plato') { const y = scrollY; render(); scrollTo(0, y); } }, true);
  $('.ficha', capa).style.setProperty('--c', colorPlato(p.id));
  ponerFotos(capa);
  // Guardar las personas en esa comida del menú (sin tocar la receta ni otros días)
  let espera;
  const guardarPersonas = () => {
    clearTimeout(espera);
    espera = setTimeout(() => guardando(async () => {
      const fila = enMenu();
      if (!fila) return;
      const { hogar_id, ...resto } = fila;
      const personas = Math.abs(n - comensales()) < 1e-9 ? null : n;
      if ((Number(fila.personas) || null) === personas) return;
      await store.reemplazar('menu', clave, [{ ...resto, personas }]);
      cambiado = true;
    }), 400);
  };
  $$('[data-escala]', capa).forEach(b => b.onclick = () => {
    n = Math.max(1, Math.round(n) + Number(b.dataset.escala));
    $('#escala-n', capa).textContent = num(n);
    $('#ficha-ings', capa).innerHTML = listaIngs(n);
    if (clave) guardarPersonas();
  });
  $('#ficha-fav', capa).onclick = e => guardando(async () => {
    await store.update('platos', p.id, { favorito: !p.favorito });
    e.target.classList.toggle('si', !!p.favorito);
    e.target.textContent = p.favorito ? '★' : '☆';
    e.target.setAttribute('aria-pressed', !!p.favorito);
  });
  $('#ficha-cocina', capa).onclick = () => modoCocina(p, ingsPara(n), pasos);
  // Al editar, la pantalla se sustituye por el editor (atrás vuelve aquí desde el editor)
  $('#ficha-editar', capa).onclick = e => { e.preventDefault(); quitar(); history.replaceState(null, '', '#plato/' + p.id); render(); scrollTo(0, 0); };
  $('#ficha-compartir', capa).onclick = () => guardando(() => compartirReceta(p, n));
  store.foto(p.id).then(f => {
    if (!f || conDibujo()) return; // con dibujo, la foto va dentro del plato
    const div = $('.ficha-foto', capa);
    div.innerHTML = `<img src="${f}" alt="">`;
    div.hidden = false;
  }).catch(() => {});
}

// ---- Compartir una receta como imagen (siempre con el mismo diseño)
async function compartirReceta(p, n = p.raciones) {
  const k = n / p.raciones;
  const ings = D().plato_ingredientes.filter(pi => pi.plato_id === p.id).map(pi => {
    const i = D().ingredientes.find(x => x.id === pi.ingrediente_id);
    return i && { nombre: nomIng(i), cant: fmtReceta(pi.cantidad * k, i.unidad), gusto: i.unidad === 'gusto' };
  }).filter(Boolean).sort((a, b) => (a.gusto - b.gusto) || a.nombre.localeCompare(b.nombre, getIdioma()));
  const pasos = String(p.receta || '').split(/\n+/).map(l => l.replace(/^\s*(\d+[.)-]?|[-•*])\s*/, '').trim()).filter(Boolean);
  const foto = await store.foto(p.id).catch(() => null);
  const img = foto ? await new Promise(ok => { const im = new Image(); im.onload = () => ok(im); im.onerror = () => ok(null); im.src = foto; }) : null;

  const W = 1080, M = 72, ANCHO = W - 2 * M;
  const C = { fondo: '#fbf3e4', tarjeta: '#ffffff', verde: '#2f9e44', verdeClaro: '#e6f4ea', naranja: '#e8743b', texto: '#1c1c1e', suave: '#6c6c70', linea: '#ece6da' };
  // Postres: frambuesa y chocolate sobre rosa claro
  if (p.tipo === 'postre') Object.assign(C, { fondo: '#fdf0f3', verde: '#c2185b', verdeClaro: '#fbe0ea', naranja: '#8d5524', linea: '#f3dde4' });
  const F = 'system-ui, -apple-system, "Segoe UI", Roboto, Helvetica, Arial, sans-serif';
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');
  const lineas = (texto, ancho, fuente) => {
    ctx.font = fuente;
    const out = []; let l = '';
    for (const w of String(texto).split(/\s+/)) {
      const prueba = l ? l + ' ' + w : w;
      if (ctx.measureText(prueba).width > ancho && l) { out.push(l); l = w; } else l = prueba;
    }
    if (l) out.push(l);
    return out;
  };
  // Dibuja todo; con pintar=false solo mide la altura
  const dibujar = pintar => {
    let y = 0;
    const txt = (s, x, yy, fuente, color, alin = 'left') => { if (!pintar) return; ctx.font = fuente; ctx.fillStyle = color; ctx.textAlign = alin; ctx.fillText(s, x, yy); };
    if (pintar) { ctx.fillStyle = C.fondo; ctx.fillRect(0, 0, W, canvas.height); }
    // Foto o franja de color
    const altoCab = img ? 560 : 28;
    if (pintar) {
      if (img) {
        const k = Math.max(W / img.width, altoCab / img.height);
        const w = img.width * k, h = img.height * k;
        ctx.drawImage(img, (W - w) / 2, (altoCab - h) / 2, w, h);
      } else { ctx.fillStyle = C.verde; ctx.fillRect(0, 0, W, altoCab); }
    }
    y = altoCab + 64;
    // Tipo y nombre
    txt(t('tipo1.' + p.tipo).toUpperCase(), M, y, `700 30px ${F}`, C.naranja);
    y += 24;
    for (const l of lineas(p.nombre, ANCHO, `800 76px ${F}`)) { y += 84; txt(l, M, y, `800 76px ${F}`, C.texto); }
    y += 56;
    txt(`👥 ${t('recetaPara', { n: num(n) })}`, M, y, `500 34px ${F}`, C.suave);
    y += 56;
    // Ingredientes
    const seccion = titulo => {
      y += 40;
      txt(titulo, M, y, `800 44px ${F}`, C.verde);
      if (pintar) { ctx.fillStyle = C.verde; ctx.fillRect(M, y + 18, 72, 6); }
      y += 44;
    };
    if (ings.length) {
      seccion(t('ingredientes'));
      for (const i of ings) {
        const ls = lineas(i.nombre, ANCHO - 300, `500 36px ${F}`);
        y += 54;
        if (pintar) { ctx.fillStyle = C.naranja; ctx.beginPath(); ctx.arc(M + 9, y - 12, 7, 0, 7); ctx.fill(); }
        ls.forEach((l, k) => txt(l, M + 34, y + k * 44, `500 36px ${F}`, C.texto));
        txt(i.cant, W - M, y, `700 36px ${F}`, i.gusto ? C.suave : C.texto, 'right');
        y += (ls.length - 1) * 44 + 18;
        if (pintar) { ctx.fillStyle = C.linea; ctx.fillRect(M + 34, y, ANCHO - 34, 2); }
      }
      y += 20;
    }
    // Pasos
    if (pasos.length) {
      seccion(t('pasoAPaso'));
      pasos.forEach((paso, k) => {
        y += 34;
        const ls = lineas(paso, ANCHO - 92, `400 36px ${F}`);
        if (pintar) {
          ctx.fillStyle = C.verdeClaro; ctx.beginPath(); ctx.arc(M + 28, y + 22, 28, 0, 7); ctx.fill();
          txt(String(k + 1), M + 28, y + 35, `800 32px ${F}`, C.verde, 'center');
        }
        ls.forEach((l, j) => txt(l, M + 92, y + 34 + j * 50, `400 36px ${F}`, C.texto));
        y += Math.max(56, ls.length * 50);
      });
    }
    // Pie
    y += 70;
    if (pintar) { ctx.fillStyle = C.verde; ctx.fillRect(0, y, W, 110); }
    txt(`🍴 ${t('appNombre')}`, W / 2, y + 68, `700 34px ${F}`, '#ffffff', 'center');
    return y + 110;
  };
  canvas.width = W; canvas.height = 10;
  canvas.height = dibujar(false);
  dibujar(true);
  const blob = await new Promise(ok => canvas.toBlob(ok, 'image/png'));
  const nombreArchivo = norm(p.nombre).replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') + '.png';
  const file = new File([blob], nombreArchivo, { type: 'image/png' });
  try {
    if (navigator.canShare?.({ files: [file] })) { await navigator.share({ files: [file], title: p.nombre }); return; }
  } catch (e) { if (e.name === 'AbortError') return; }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob); a.download = nombreArchivo;
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  toast(t('recetaDescargada'));
}

// Modo cocina: pantalla completa, letra grande, un paso cada vez y sin que se apague la pantalla
async function modoCocina(p, ings, pasos) {
  const paginas = [
    `<h3>${t('ingredientes')}</h3><ul class="ficha-ings">${ings.map(i => `<li><span>${esc(i.nombre)}</span><span>${i.cant}</span></li>`).join('')}</ul>`,
    ...pasos.map((x, k) => `<p class="paso-n">${t('paso', { n: k + 1, t: pasos.length })}</p><p class="paso">${esc(x)}</p>`),
  ];
  let i = 0, bloqueo = null;
  const pedirBloqueo = async () => {
    try { bloqueo = await navigator.wakeLock?.request('screen'); } catch { bloqueo = null; }
  };
  const alVolver = () => { if (document.visibilityState === 'visible' && capa.isConnected) pedirBloqueo(); };
  const capa = document.createElement('div');
  capa.className = 'cocina';
  capa.style.setProperty('--c', colorPlato(p.id));
  capa.innerHTML = `
    <header><button class="icono" id="c-cerrar" aria-label="${t('cerrar')}">✕</button><h2>${esc(p.nombre)}</h2><span id="c-pos"></span></header>
    <div class="c-pagina" id="c-pag"></div>
    <footer>
      <button class="boton" id="c-ant">‹ ${t('anterior')}</button>
      <button class="boton primario" id="c-sig">${t('siguiente')} ›</button>
    </footer>
    <p class="c-aviso" id="c-aviso" hidden>${t('pantallaEncendidaNo')}</p>`;
  const pintar = () => {
    $('#c-pag', capa).innerHTML = paginas[i];
    $('#c-pos', capa).textContent = `${i + 1}/${paginas.length}`;
    $('#c-ant', capa).disabled = i === 0;
    $('#c-sig', capa).textContent = i === paginas.length - 1 ? `${t('terminar')} ✓` : `${t('siguiente')} ›`;
  };
  const cerrar = () => { bloqueo?.release?.().catch(() => {}); document.removeEventListener('visibilitychange', alVolver); capa.remove(); };
  $('#c-cerrar', capa).onclick = cerrar;
  $('#c-ant', capa).onclick = () => { if (i > 0) { i--; pintar(); } };
  $('#c-sig', capa).onclick = () => { if (i < paginas.length - 1) { i++; pintar(); } else cerrar(); };
  // Deslizar a izquierda/derecha para cambiar de paso
  let x0 = null;
  capa.addEventListener('touchstart', e => { x0 = e.touches[0].clientX; }, { passive: true });
  capa.addEventListener('touchend', e => {
    if (x0 == null) return;
    const dx = e.changedTouches[0].clientX - x0; x0 = null;
    if (Math.abs(dx) > 60) $(dx < 0 ? '#c-sig' : '#c-ant', capa).click();
  });
  document.body.append(capa);
  pintar();
  await pedirBloqueo();
  if (!bloqueo) $('#c-aviso', capa).hidden = false;
  document.addEventListener('visibilitychange', alVolver);
}

// ------------------------------------------------------------ Vista: Menú
// Platos fijos de cada comida: la comida lleva 1º y 2º; la cena, un plato.
// Además, cada comida admite hasta 5 guarniciones (osagarriak), cada una con su ración.
const HUECOS_GUARN = ['guarnicion', 'guarnicion2', 'guarnicion3', 'guarnicion4', 'guarnicion5'];
const esGuarn = o => String(o || '').startsWith('guarnicion');
const RACIONES = [0.5, 1, 1.5];
const txtRacion = r => ({ 0.5: '½', 1: '1', 1.5: '1½' }[r] || num(r));

// Tipos de plato que valen en cada hueco del menú
const TIPOS_HUECO = {
  'comida.primero': ['primero'],
  'comida.segundo': ['segundo'],
  'cena.primero': ['segundo', 'primero'],
  guarnicion: ['guarnicion', 'primero', 'segundo'],
  'comida.postre': ['postre'],
  'cena.postre': ['postre'],
};
const ORDEN_HUECOS = ['primero', 'segundo', ...HUECOS_GUARN, 'postre'];

const marcaTemporada = p => deTemporada(p, D()) ? ` <span class="hc" title="${t('deTemporada')}">🌱</span>` : '';
const marcaHC = p => (deTemporada(p, D()) ? ` <span class="hc" title="${t('deTemporada')}">🌱</span>` : '')
  + (altoEnHidratos(p, D()) ? ` <span class="hc" title="${t('altoHidratos')}">🍞</span>` : '');
const racionDe = m => Number(m.racion) || 1;

// Lo que se ve de cada día en los temas Mesa puesta y Colores (al leer y al editar)
function diasTema(editar) {
  const mesa = tema() === 'mesa', hoy = iso(new Date());
  if (mesa && diaSel < 0) diaSel = semana === lunesHoy() ? indiceHoy() : 0;
  const dias = t('dias').map((nombre, i) => ({ i, nombre, f: addDias(semana, i), corto: t('cortos')[i] }));
  const resumen = (i, c) => esc(filasComida({ semana, dia: i + 1, comida: c }).filter(m => tipoDe(m) !== 'guarnicion').map(m => platoPorId(m.plato_id).nombre).join(', ')
    || filasComida({ semana, dia: i + 1, comida: c }).map(m => platoPorId(m.plato_id).nombre).join(', ') || t('libre'));
  const comidaL = (i, c) => {
    const filas = filasComida({ semana, dia: i + 1, comida: c });
    return `<div class="comida-l"><span class="etq">${t(c)}</span>${filas.length ? `<ul>${filas.map(m => {
      const p = platoPorId(m.plato_id), extra = notaPlato(m), con = `${mesa ? imgPlato(p) : ''}<span class="nom">${esc(p.nombre)}${extra}</span>`;
      return `<li class="${p.tipo}">${p.tipo === 'guarnicion' || p.preparado ? `<span class="it">${con}</span>`
        : `<button class="it" data-ver="${p.id}" data-clave="${m.dia}|${m.comida}|${m.orden || 'primero'}">${con}</button>`}</li>`;
    }).join('')}</ul>` : `<span class="nada">${t('libre')}</span>`}</div>`;
  };
  const cuerpo = i => COMIDAS.map(c => editar ? comidaEditar(i, c) : comidaL(i, c)).join('');
  const lectura = i => editar ? '' : `lectura" data-dia-tarjeta="${i + 1}`;
  if (tema() === 'nevera') {
    return `<div class="puerta">${dias.map(x => `
      <section class="dia nota ${x.f === hoy ? 'hoy' : ''} ${lectura(x.i)}" style="--c: var(--d${x.i + 1})">
        <h2>${x.nombre} <small>${fecha(x.f).getDate()} ${mes(fecha(x.f))}</small>${editar ? '' : checksDia(x.i + 1)}</h2>${cuerpo(x.i)}</section>`).join('')}</div>`;
  }
  if (mesa) {
    const d = dias[diaSel];
    return `
      <div class="tira" role="group">${dias.map(x => `<button data-dia-sel="${x.i}" aria-pressed="${x.i === diaSel}" aria-label="${x.nombre} ${fecha(x.f).getDate()}" class="${x.f === hoy ? 'hoy' : ''}"><b>${x.corto}</b><span>${fecha(x.f).getDate()}</span></button>`).join('')}</div>
      <section class="mantel dia"><h2>${d.nombre} ${editar ? '' : checksDia(d.i + 1)}</h2>${cuerpo(d.i)}</section>
      <section class="todas"><h3>${t('asteOsoa')}</h3>${dias.map(x => `
        <div class="fila-dia ${x.f === hoy ? 'hoy' : ''} ${lectura(x.i)}"><button data-dia-sel="${x.i}" data-subir aria-pressed="${x.i === diaSel}"><b>${x.corto}</b>
          <span>${COMIDAS.map(c => `<span class="ln"><small>${t(c)}</small> ${resumen(x.i, c)}</span>`).join('')}</span></button></div>`).join('')}</section>`;
  }
  return `<div class="bandas">${dias.map(x => {
    const ab = x.i === diaSel;
    return `<section class="dia banda ${x.f === hoy ? 'hoy' : ''} ${ab ? 'abierta' : ''} ${lectura(x.i)}" style="--c: var(--d${x.i + 1})">
      <button class="banda-cab" data-abrir="${x.i}" aria-expanded="${ab}"><span class="banda-tit"><b>${x.nombre}</b><b>${fecha(x.f).getDate()}</b></span>
        ${ab ? '' : COMIDAS.map(c => `<span class="ln">${resumen(x.i, c)}</span>`).join('')}</button>
      ${ab ? `<div class="banda-cuerpo">${cuerpo(x.i)}${editar ? '' : checksDia(x.i + 1)}</div>` : ''}</section>`;
  }).join('')}</div>`;
}
function enlazarDias(el) {
  $$('[data-dia-sel]', el).forEach(b => b.onclick = () => { diaSel = Number(b.dataset.diaSel); repintarMenu(); if ('subir' in b.dataset) scrollTo(0, 0); });
  $$('[data-abrir]', el).forEach(b => b.onclick = () => {
    const i = Number(b.dataset.abrir);
    if (diaSel === i) { diaSel = -1; repintarMenu(); } else irADia(i);
  });
  ponerFotos(el);
}
// (½), (5 pertsona) y la marca de sobras detrás del nombre del plato
const notaPlato = m => (racionDe(m) !== 1 ? ` <small class="racion">(${txtRacion(racionDe(m))})</small>` : '')
  + (Number(m.personas) ? ` <small class="racion">(${t('nPersonas', { n: num(m.personas) })})</small>` : '')
  + (m.sobras ? ` <small class="marca-sobras">${emo('♻️')}${t('sobras')}</small>` : '');

// Comprobación del día: mínimos de hidratos, verdura y proteína (comida + cena)
function checksDia(dia) {
  const filas = D().menu.filter(m => m.semana === semana && m.dia === dia && platoPorId(m.plato_id));
  if (!filas.length) return '';
  const tot = { hc: 0, verdura: 0, proteina: 0 };
  for (const m of filas) {
    const n = nutrientesPorPersona(platoPorId(m.plato_id), D());
    for (const k in tot) tot[k] += n[k] * racionDe(m);
  }
  const ok = k => tot[k] >= cfg.minimos[k];
  const todo = Object.keys(tot).every(ok);
  return `<span class="checks ${todo ? 'todo' : ''}" title="${Object.keys(tot).map(k => `${t('nut.' + k)}: ${Math.round(tot[k])} g`).join(' · ')}">
    ${Object.keys(tot).map(k => `<span class="chk ${ok(k) ? 'ok' : 'no'}">${ICO_NUT(k)}</span>`).join('')}${todo ? '<span class="chk-todo">✓</span>' : ''}</span>`;
}

function vistaMenuLectura(el) {
  const menu = D().menu.filter(m => m.semana === semana);
  const hoy = iso(new Date());
  const platoDe = id => D().platos.find(p => p.id === id);
  const lineas = (dia, c) => {
    const filas = filasComida({ semana, dia, comida: c });
    return filas.map(m => {
      const p = platoDe(m.plato_id);
      if (!p) return '';
      const g = p.tipo === 'guarnicion';
      const ver = g || p.preparado ? '' : ` <button class="ver" data-ver="${p.id}" data-clave="${m.dia}|${m.comida}|${m.orden || 'primero'}" aria-label="${t('verPlato')}">${ICONO_VER}</button>`;
      const pos = p.tipo === 'postre';
      return `<li class="${g ? 'guarnicion' : pos ? 'postre' : ''}">${g ? '<span class="pre">+ </span>' : pos ? `<span class="pre">${t('orden.postre')}: </span>` : ''}${esc(p.nombre)}${notaPlato(m)}${ver}</li>`;
    }).join('');
  };
  const hayChecks = menu.some(m => platoDe(m.plato_id));
  const dias = tema() ? diasTema(false) : t('dias').map((dia, i) => {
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
      ${hayChecks ? `<p class="ayuda">${t('checksAyuda', cfg.minimos)}</p>` : ''}
      ${menu.some(m => m.sobras) ? `<p class="ayuda">${tema() ? `${t('sobras')}:` : '♻️ ='} ${t('sobrasAyuda')}</p>` : ''}
      <div class="acciones">
        <a class="boton primario" href="#lista">${tema() ? t('verLista').replace(/^\S+ /, '') : t('verLista')}</a>
        ${menu.length < 21 ? `<button class="boton" id="auto">${emo('✨')}${t('menuAuto')}</button>` : ''}
      </div>
    </main>`;
  $('#editar', el).onclick = () => { editandoMenu = true; copiaMenu = D().menu.map(m => ({ ...m })); renderMismoDia(); };
  const auto = $('#auto', el);
  if (auto) auto.onclick = () => proponerMenu();
  const claveDe = b => { if (!b.dataset.clave) return null; const [dia, comida, orden] = b.dataset.clave.split('|'); return { semana, dia: Number(dia), comida, orden }; };
  $$('[data-ver]', el).forEach(b => b.onclick = e => { e.stopPropagation(); verPlato(b.dataset.ver, claveDe(b)); });
  enlazarSemana(el);
  enlazarDias(el);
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

// ---- Edición del menú: por comida, sus platos y un solo botón para añadir de cualquier tipo
const platoPorId = id => D().platos.find(p => p.id === id);
const tipoDe = m => platoPorId(m.plato_id)?.tipo;
const esPrincipal = m => tipoDe(m) === 'primero' || tipoDe(m) === 'segundo';
// Cada plato se nombra por su tipo, aunque haya dos iguales. Si es el único principal de la comida,
// es «plato único» (en la cena, «plato»); las guarniciones y el postre no cuentan para eso.
const etiquetaPlato = (m, filas) => t(esPrincipal(m) && filas.filter(esPrincipal).length === 1
  ? (m.comida === 'cena' ? 'orden.plato' : 'orden.unico') : `orden.${tipoDe(m)}`);
const filasComida = comida => D().menu.filter(m => store._match(m, comida) && platoPorId(m.plato_id))
  .sort((a, b) => TIPOS.indexOf(tipoDe(a)) - TIPOS.indexOf(tipoDe(b)) || ORDEN_HUECOS.indexOf(a.orden) - ORDEN_HUECOS.indexOf(b.orden));
const nombreComida = c => `${t('dias')[c.dia - 1]} · ${t(c.comida)}`;
// La ración (½, 1, 1½) se elige en guarniciones y platos preparados
const conRacion = m => tipoDe(m) === 'guarnicion' || racionDe(m) !== 1 || !!platoPorId(m.plato_id)?.preparado;

// Los cambios del menú se guardan de uno en uno y en orden, aunque se toque muy rápido
let colaMenu = Promise.resolve();
const cambiarMenu = fn => (colaMenu = colaMenu.then(() => guardando(fn)));

// Hueco (columna orden) donde se guarda un plato según su tipo. Si el suyo está ocupado se guarda en uno
// de los de guarnición, pero se sigue mostrando con su tipo.
// El postre es uno por comida: el nuevo sustituye al anterior. null = no cabe.
function huecoPara(p, comida, filas) {
  if (p.tipo === 'postre') return 'postre';
  const suyo = p.tipo === 'guarnicion' ? null : comida === 'cena' ? 'primero' : p.tipo;
  const libre = o => !filas.some(m => m.orden === o);
  return suyo && libre(suyo) ? suyo : HUECOS_GUARN.find(libre) || null;
}
async function ponerPlato(comida, p, cambiar = null) {
  const filas = filasComida(comida).filter(m => m.orden !== cambiar?.orden);
  // Al cambiar un plato por otro se respeta su hueco si el nuevo también vale ahí
  const tipos = cambiar && TIPOS_HUECO[esGuarn(cambiar.orden) ? 'guarnicion' : `${comida.comida}.${cambiar.orden}`];
  const orden = tipos?.includes(p.tipo) ? cambiar.orden : huecoPara(p, comida.comida, filas);
  if (!orden) { toast(t('comidaLlena')); return false; }
  const fila = { ...comida, orden, plato_id: p.id };
  if (cambiar?.personas) fila.personas = cambiar.personas;
  if (cambiar && racionDe(cambiar) !== 1 && conRacion(fila)) fila.racion = racionDe(cambiar);
  await store.reemplazar('menu', { ...comida, orden }, [fila]);
  if (cambiar && cambiar.orden !== orden) await store.remove('menu', { ...comida, orden: cambiar.orden });
  return true;
}
// Vuelve a pintar el menú sin mover la página ni cerrar lo que esté abierto encima
function repintarMenu() {
  if (!['', '#menu'].includes(location.hash)) return;
  const y = scrollY; vistaMenu($('#vista')); scrollTo(0, y);
}

// Una comida al editar: sus platos, ⋯ y el botón de añadir
function comidaEditar(i, c) {
  const filas = filasComida({ semana, dia: i + 1, comida: c });
  const nombre = nombreComida({ dia: i + 1, comida: c });
  return `
  <div class="comida" data-dia="${i + 1}" data-comida="${c}">
    <div class="comida-tit"><span>${t(c)}</span>
      ${filas.length ? `<button class="mas-op" data-opciones aria-label="${t('masOpciones')} · ${nombre}">⋯</button>` : ''}</div>
    <div class="platos-m">${filas.map(m => `
    <button class="plato-m" data-orden="${m.orden}">${tema() === 'mesa' ? imgPlato(platoPorId(m.plato_id)) : ''}<span class="etq">${etiquetaPlato(m, filas)}</span>
      <span class="nom">${esc(platoPorId(m.plato_id).nombre)}${notaPlato(m)}</span></button>`).join('')}
    <button class="anadir-plato" data-anadir aria-label="${t('anadirPlato')} · ${nombre}"><i>＋</i> ${t('anadirPlato')}</button></div>
  </div>`;
}

function vistaMenu(el) {
  if (!editandoMenu) return vistaMenuLectura(el);
  const menu = D().menu.filter(m => m.semana === semana);
  const hoy = iso(new Date());
  el.innerHTML = `
    ${cabeceraSemana(t('tab.menu'), `<span class="botones-cab"><button class="boton-cab gris" id="cancelar">${t('cancelar')}</button><button class="boton-cab primario" id="listo">${t('listo')}</button></span>`)}
    <main>
      ${tema() ? diasTema(true) : t('dias').map((dia, i) => {
        const f = addDias(semana, i);
        return `
        <section class="tarjeta dia ${f === hoy ? 'hoy' : ''}">
          <h2>${dia} <small>${fecha(f).getDate()} ${mes(fecha(f))}</small></h2>
          ${COMIDAS.map(c => comidaEditar(i, c)).join('')}
        </section>`;
      }).join('')}
      <div class="acciones">
        <a class="boton primario" href="#lista">${tema() ? t('verLista').replace(/^\S+ /, '') : t('verLista')}</a>
        <button class="boton" id="auto">${emo('✨')}${t('menuAuto')}</button>
        <button class="boton" id="copiar">${t('copiarSemana')}</button>
        <button class="boton peligro" id="vaciar">${t('vaciarSemana')}</button>
      </div>
    </main>`;

  const comidaDe = b => { const x = b.closest('.comida').dataset; return { semana, dia: Number(x.dia), comida: x.comida }; };
  $$('[data-anadir]', el).forEach(b => b.onclick = () => buscarPlato(comidaDe(b)));
  $$('[data-opciones]', el).forEach(b => b.onclick = () => opcionesComida(comidaDe(b)));
  $$('.plato-m', el).forEach(b => b.onclick = () => opcionesPlatoMenu({ ...comidaDe(b), orden: b.dataset.orden }));
  $('#listo', el).onclick = () => { editandoMenu = false; copiaMenu = null; renderMismoDia(); };
  // Ezeztatu: deja el menú (de todas las semanas tocadas) como estaba al pulsar Aldatu
  $('#cancelar', el).onclick = () => cambiarMenu(async () => {
    if (copiaMenu) {
      const clave = rows => JSON.stringify(rows.map(({ hogar_id, ...r }) => JSON.stringify(Object.entries({ racion: 1, sobras: false, ...r }).map(([k, v]) => [k, k === 'racion' ? Number(v) : v]).sort())).sort());
      const semanas = new Set([...copiaMenu, ...D().menu].map(m => m.semana));
      for (const sem of semanas) {
        const antes = copiaMenu.filter(m => m.semana === sem), ahora = D().menu.filter(m => m.semana === sem);
        if (clave(antes) !== clave(ahora)) await store.reemplazar('menu', { semana: sem }, antes.map(({ hogar_id, ...r }) => r));
      }
    }
    editandoMenu = false; copiaMenu = null;
    renderMismoDia();
  });
  $('#copiar', el).onclick = () => elegirSemanaACopiar();
  $('#auto', el).onclick = () => proponerMenu();
  $('#vaciar', el).onclick = () => quitarDelMenu({ semana }, t('semanaVaciada'));
  enlazarSemana(el);
  enlazarDias(el);
}

// Quita del menú lo que cumple el filtro (un plato, una comida o la semana) y ofrece deshacerlo
function quitarDelMenu(filtro, aviso) {
  return cambiarMenu(async () => {
    const filas = D().menu.filter(m => store._match(m, filtro)).map(m => ({ ...m }));
    if (!filas.length) return;
    await store.remove('menu', filtro);
    repintarMenu();
    toast(aviso, () => cambiarMenu(async () => { await store.reemplazar('menu', filtro, filas); repintarMenu(); }));
  });
}

// Botón ⋯ de una comida: sobras y vaciar
function opcionesComida(comida) {
  const filas = filasComida(comida);
  const { capa, cerrar } = abrirHoja(`
    <h2>${nombreComida(comida)}</h2>
    <div class="opciones">
      <button data-op="sobras">${emo('♻️')}${t('pasarSobras')}</button>
      <button data-op="vaciar" class="peligro">${t('vaciarComida', { c: t(comida.comida) })}</button>
    </div>`, nombreComida(comida));
  $('[data-op="sobras"]', capa).onclick = () => {
    cerrar();
    elegirSobras(comida, filas);
  };
  $('[data-op="vaciar"]', capa).onclick = () => {
    cerrar();
    quitarDelMenu(comida, t('comidaVaciada', { c: nombreComida(comida) }));
  };
}

// Al tocar un plato ya puesto: ración, cambiar, receta y quitar
function opcionesPlatoMenu(clave) {
  const { orden, ...comida } = clave;
  const fila = () => D().menu.find(m => store._match(m, clave));
  const m = fila(), p = m && platoPorId(m.plato_id);
  if (!p) return;
  const { capa, cerrar } = abrirHoja(`
    <p class="ficha-tipo">${nombreComida(comida)} · ${etiquetaPlato(m, filasComida(comida))}</p>
    <h2>${esc(p.nombre)}</h2>
    ${conRacion(m) ? `<div class="op-racion"><span>${t('racion')}</span>${RACIONES.map(r =>
      `<button data-racion="${r}" aria-pressed="${r === racionDe(m)}">${txtRacion(r)}</button>`).join('')}</div>` : ''}
    <div class="opciones">
      <button data-op="cambiar">${t('cambiarPlato')}</button>
      ${p.tipo === 'guarnicion' || p.preparado ? '' : `<button data-op="receta">${t('verReceta')}</button>`}
      ${m.sobras ? `<button data-op="sin-sobras">${t('quitarSobras')}</button>` : ''}
      <button data-op="quitar" class="peligro">${t('quitar')}</button>
    </div>`, p.nombre);
  $$('[data-racion]', capa).forEach(b => b.onclick = () => {
    $$('[data-racion]', capa).forEach(x => x.setAttribute('aria-pressed', x === b));
    cambiarMenu(async () => {
      const f = fila();
      if (f) await store.reemplazar('menu', clave, [{ ...f, racion: Number(b.dataset.racion) }]);
      repintarMenu();
    });
  });
  $('[data-op="cambiar"]', capa).onclick = () => { cerrar(); buscarPlato(comida, fila()); };
  const sinSobras = $('[data-op="sin-sobras"]', capa);
  if (sinSobras) sinSobras.onclick = () => {
    cerrar();
    cambiarMenu(async () => {
      const f = fila();
      if (f) await store.reemplazar('menu', clave, [{ ...f, sobras: false }]);
      repintarMenu();
    });
  };
  const receta = $('[data-op="receta"]', capa);
  if (receta) receta.onclick = () => { cerrar(); verPlato(p.id, clave); };
  $('[data-op="quitar"]', capa).onclick = () => { cerrar(); quitarDelMenu(clave, t('quitado', { n: p.nombre })); };
}

// ---- Buscador de platos a pantalla completa
// Busca por nombre o ingrediente (en los dos idiomas). Todas las palabras tienen que aparecer.
// Primero los que empiezan por lo escrito, luego los que lo llevan en el nombre y luego por ingrediente.
function buscarEnPlatos(platos, q) {
  const nq = norm(q), palabras = nq.split(/\s+/).filter(Boolean);
  if (!palabras.length) return platos;
  const ings = new Map(D().ingredientes.map(i => [i.id, `${norm(i.nombre)} ${norm(nombreEu(i))}`]));
  const texto = new Map();
  for (const pi of D().plato_ingredientes) texto.set(pi.plato_id, `${texto.get(pi.plato_id) || ''} ${ings.get(pi.ingrediente_id) || ''}`);
  const nivel = p => {
    const n = norm(p.nombre);
    if (n.startsWith(nq)) return 0;
    if (palabras.every(w => n.includes(w))) return 1;
    return palabras.every(w => n.includes(w) || (texto.get(p.id) || '').includes(w)) ? 2 : 9;
  };
  return platos.map(p => [p, nivel(p)]).filter(([, k]) => k < 9).sort((a, b) => a[1] - b[1]).map(([p]) => p);
}
function resaltar(nombre, q) {
  const n = norm(nombre), nq = norm(q), i = nq && n.length === nombre.length ? n.indexOf(nq) : -1;
  return i < 0 ? esc(nombre) : `${esc(nombre.slice(0, i))}<mark>${esc(nombre.slice(i, i + nq.length))}</mark>${esc(nombre.slice(i + nq.length))}`;
}
// cambiar: fila del menú que se sustituye (se elige uno y se cierra). Sin ella se pueden añadir varios seguidos.
function buscarPlato(comida, cambiar = null) {
  let q = '', filtro = '';
  const titulo = nombreComida(comida);
  const { capa, cerrar } = abrirHoja('', titulo, repintarMenu, true);
  capa.classList.add('buscador');
  $('.ficha', capa).innerHTML = `
    <div class="b-cab">
      <div class="b-tit"><h2>${titulo}</h2><button class="boton-cab ${cambiar ? 'gris' : 'primario'}" data-fin>${t(cambiar ? 'cancelar' : 'hecho')}</button></div>
      ${cambiar ? `<p class="ayuda">${t('cambiarPor', { n: esc(platoPorId(cambiar.plato_id)?.nombre) })}</p>` : ''}
      <input type="search" placeholder="${t('buscar')}" aria-label="${t('buscar')}" autocomplete="off" autocorrect="off" autocapitalize="off" spellcheck="false" enterkeyhint="search">
      <div class="b-tipos">${TIPOS.map(tp => `<button class="chip" data-tipo="${tp}" aria-pressed="false">${t('tab.' + tp)}</button>`).join('')}</div>
    </div>
    <div class="b-lista"></div>
    ${cambiar ? '' : '<p class="b-pie" role="status"></p>'}`;
  const campo = $('input', capa), lista = $('.b-lista', capa);
  $('[data-fin]', capa).onclick = cerrar;

  const ingsDe = new Map(), nombres = new Map(D().ingredientes.map(i => [i.id, nomIng(i)]));
  for (const pi of D().plato_ingredientes) if (nombres.has(pi.ingrediente_id)) ingsDe.set(pi.plato_id, [...(ingsDe.get(pi.plato_id) || []), nombres.get(pi.ingrediente_id)]);
  const fila = (p, sub) => {
    const puesto = filasComida(comida).some(m => m.plato_id === p.id);
    return `<li><button data-plato="${p.id}" aria-pressed="${puesto}">${conDibujo() ? imgPlato(p) : ''}<span class="txt"><span>${p.preparado ? emo('🛒') : ''}${estrella(p)}${resaltar(p.nombre, q)}${marcaHC(p)}</span>
      <small>${esc(sub)}</small></span><span class="b-marca" aria-hidden="true">${puesto ? '✓' : '＋'}</span></button></li>`;
  };
  const pintar = () => {
    const todos = platosOrdenados().filter(p => !filtro || p.tipo === filtro);
    const ings = p => (ingsDe.get(p.id) || []).join(', ');
    const conTipo = p => [t('tipo1.' + p.tipo), ings(p)].filter(Boolean).join(' · ');
    let grupos;
    if (norm(q)) grupos = [[t('resultados'), buscarEnPlatos(todos, q).map(p => fila(p, conTipo(p)))]];
    else if (filtro) grupos = [[t('tipos.' + filtro), [...todos].sort((a, b) => !!b.favorito - !!a.favorito).map(p => fila(p, ings(p)))]];
    else grupos = [
      [t('favoritos'), todos.filter(p => p.favorito).map(p => fila(p, conTipo(p)))],
      [t('haceMucho'), platosOlvidados().map(([p, w]) => fila(p, `${t('tipo1.' + p.tipo)} · ${txtHace(w)}`))],
      ...TIPOS.map(tp => [t('tipos.' + tp), todos.filter(p => p.tipo === tp).map(p => fila(p, ings(p)))]),
    ];
    grupos = grupos.filter(([, l]) => l.length);
    lista.innerHTML = grupos.map(([g, l]) => `<h3 class="sub">${g}</h3><ul>${l.join('')}</ul>`).join('') || `<p class="vacio">${t('noPlatos')}</p>`;
    ponerFotos(lista);
    $$('[data-tipo]', capa).forEach(b => { const si = b.dataset.tipo === filtro; b.classList.toggle('activo', si); b.setAttribute('aria-pressed', si); });
    const pie = $('.b-pie', capa), puestos = filasComida(comida).map(m => platoPorId(m.plato_id).nombre);
    if (pie) pie.innerHTML = puestos.length ? `<span>${t('enEstaComida')}</span> ${esc(puestos.join(', '))}` : `<span>${t('comidaVacia')}</span>`;
  };
  const arriba = () => { lista.scrollTop = 0; };
  campo.oninput = () => { q = campo.value; pintar(); arriba(); };
  campo.onkeydown = e => { if (e.key === 'Enter') campo.blur(); };
  $$('[data-tipo]', capa).forEach(b => b.onclick = () => { filtro = filtro === b.dataset.tipo ? '' : b.dataset.tipo; pintar(); arriba(); });
  lista.addEventListener('touchmove', () => campo.blur(), { passive: true }); // al desplazar se esconde el teclado
  lista.onclick = e => {
    const id = e.target.closest('[data-plato]')?.dataset.plato, p = id && platoPorId(id);
    if (!p) return;
    cambiarMenu(async () => {
      if (cambiar) { if (id === cambiar.plato_id || await ponerPlato(comida, p, cambiar)) cerrar(); return; }
      const ya = filasComida(comida).find(m => m.plato_id === id);
      if (ya) await store.remove('menu', { ...comida, orden: ya.orden });
      else if (!await ponerPlato(comida, p)) return;
      if (q) { q = campo.value = ''; arriba(); }
      pintar();
    });
  };
  // iOS: el teclado tapa la parte de abajo; la pantalla se ajusta a lo que queda visible
  const vv = window.visualViewport;
  if (vv) {
    const ajustar = () => {
      if (!capa.isConnected) { vv.removeEventListener('resize', ajustar); vv.removeEventListener('scroll', ajustar); return; }
      const teclado = innerHeight - vv.height > 100;
      capa.style.top = teclado ? `${vv.offsetTop}px` : '';
      capa.style.height = teclado ? `${vv.height}px` : '';
      capa.classList.toggle('teclado', teclado);
    };
    vv.addEventListener('resize', ajustar); vv.addEventListener('scroll', ajustar);
  }
  pintar();
}

// ---- Sobras: 1) qué platos han sobrado, 2) a qué comida pasan, 3) si ya tiene platos, añadir o reemplazar
function elegirSobras(comida, filas) {
  if (filas.length === 1) return elegirDestinoSobras(comida, filas);
  const { capa, cerrar } = abrirHoja(`
    <h2>${emo('♻️')}${t('queSobro')}</h2>
    <p class="ayuda">${nombreComida(comida)}</p>
    <div class="marcar">${filas.map((m, i) => `
      <button data-sobra="${i}" aria-pressed="false"><span class="casilla" aria-hidden="true"></span><span>${esc(platoPorId(m.plato_id).nombre)}</span></button>`).join('')}</div>
    <button class="boton primario" data-seguir disabled>${t('elegirDia')}</button>`, t('queSobro'));
  const marcados = () => filas.filter((m, i) => $(`[data-sobra="${i}"]`, capa).getAttribute('aria-pressed') === 'true');
  $$('[data-sobra]', capa).forEach(b => b.onclick = () => {
    b.setAttribute('aria-pressed', b.getAttribute('aria-pressed') !== 'true');
    $('[data-seguir]', capa).disabled = !marcados().length;
  });
  $('[data-seguir]', capa).onclick = () => { const m = marcados(); cerrar(); elegirDestinoSobras(comida, m); };
}

// Elegir a qué comida (hasta 7 días después) pasan las sobras
function elegirDestinoSobras({ semana: sem, dia, comida }, filas) {
  const origen = addDias(sem, dia - 1);
  const huecos = [];
  for (let k = 0; k <= 7; k++) {
    const f = addDias(origen, k);
    for (const c of COMIDAS) {
      if (k === 0 && (c === comida || comida === 'cena')) continue; // solo comidas posteriores
      if (k === 7 && comida === 'comida' && c === 'cena') continue; // como mucho una semana
      const d = (fecha(f).getDay() + 6) % 7 + 1;
      huecos.push({ semana: addDias(f, -(d - 1)), dia: d, comida: c });
    }
  }
  const { capa, cerrar } = abrirHoja(`
    <h2>${emo('♻️')}${t('sobrasTitulo')}</h2>
    <p class="ayuda">${nombresPlatos(filas)}</p>
    <ul class="lista-semanas">${huecos.map((h, i) => {
      const f = addDias(h.semana, h.dia - 1);
      return `<li><button data-destino="${i}"><strong>${t('dias')[h.dia - 1]} ${fecha(f).getDate()} ${mes(fecha(f))} · ${t(h.comida)}</strong>
        <small>${nombresPlatos(filasComida(h)) || t('libre')}</small></button></li>`;
    }).join('')}</ul>`, t('sobrasTitulo'));
  $$('[data-destino]', capa).forEach(b => b.onclick = () => {
    const destino = huecos[Number(b.dataset.destino)];
    cerrar();
    if (filasComida(destino).length) preguntarSobras(destino, filas);
    else pasarSobras(destino, filas, true);
  });
}
const nombresPlatos = filas => esc(filas.map(m => platoPorId(m.plato_id).nombre).join(', '));

// La comida elegida ya tiene platos: se ve cómo quedaría en cada caso
function preguntarSobras(destino, filas) {
  const titulo = t('yaTienePlatos', { c: nombreComida(destino) });
  const ahora = filasComida(destino), suma = filasSobras(destino, filas, ahora);
  const queda = suma && [...ahora.filter(m => !suma.some(x => x.orden === m.orden)), ...suma];
  const { capa, cerrar } = abrirHoja(`
    <h2>${titulo}</h2>
    <p class="ayuda">${t('ahoraHay')} ${nombresPlatos(ahora)}</p>
    <div class="elegir">
      <button class="primario" data-modo="anadir" ${suma ? '' : 'disabled'}><b>${t('anadir')}</b><small>${suma ? `${t('quedaria')} ${nombresPlatos(queda)}` : t('comidaLlena')}</small></button>
      <button data-modo="reemplazar"><b>${t('reemplazar')}</b><small>${t('quedaria')} ${nombresPlatos(filas)}</small></button>
      <button data-modo=""><b>${t('cancelar')}</b></button>
    </div>`, titulo);
  $$('[data-modo]', capa).forEach(b => b.onclick = () => {
    cerrar();
    if (b.dataset.modo) pasarSobras(destino, filas, b.dataset.modo === 'reemplazar');
  });
}

// Filas del menú para poner las sobras junto a los platos que ya hay. null = no caben.
// Si el plato ya estaba en esa comida no se repite: pasa a ser sobras.
function filasSobras(destino, filas, ahora) {
  const nuevas = [];
  for (const m of filas) {
    const ocupadas = [...ahora, ...nuevas];
    const orden = ocupadas.find(x => x.plato_id === m.plato_id)?.orden || huecoPara(platoPorId(m.plato_id), destino.comida, ocupadas);
    if (!orden) return null;
    if (nuevas.some(x => x.orden === orden)) continue;
    nuevas.push({ ...destino, orden, plato_id: m.plato_id, racion: racionDe(m), sobras: true });
  }
  return nuevas;
}
function pasarSobras(destino, filas, reemplazar) {
  return cambiarMenu(async () => {
    const nuevas = filasSobras(destino, filas, reemplazar ? [] : filasComida(destino));
    if (!nuevas) return toast(t('comidaLlena'));
    // Al añadir solo se tocan los huecos que ocupan las sobras
    const claves = reemplazar ? [destino] : nuevas.map(({ orden }) => ({ ...destino, orden }));
    const antes = claves.map(k => D().menu.filter(m => store._match(m, k)).map(m => ({ ...m })));
    const poner = async listas => { for (const [i, k] of claves.entries()) await store.reemplazar('menu', k, listas[i]); repintarMenu(); };
    await poner(reemplazar ? [nuevas] : nuevas.map(m => [m]));
    toast(t('sobrasPasadas', { d: nombreComida(destino) }), () => cambiarMenu(() => poner(antes)));
  });
}

// Copiar a esta semana el menú de otra semana que ya esté hecha
function elegirSemanaACopiar() {
  const semanas = [...new Set(D().menu.map(m => m.semana))].filter(x => x !== semana).sort().reverse().slice(0, 12);
  if (!semanas.length) return toast(t('noHayOtrasSemanas'));
  const { capa, cerrar } = abrirHoja(`
    <h2>${t('copiarTitulo')}</h2>
    <p class="ayuda">${t('copiarAyuda', { s: fmtSemana(semana) })}</p>
    <ul class="lista-semanas">${semanas.map(x => {
      const filas = D().menu.filter(m => m.semana === x);
      const nombres = [...new Set(filas.filter(m => tipoDe(m) !== 'guarnicion').map(m => D().platos.find(p => p.id === m.plato_id)?.nombre).filter(Boolean))];
      return `<li><button data-copiar="${x}"><strong>${fmtSemana(x)}</strong>
        <small>${esc(nombres.slice(0, 4).join(', '))}${nombres.length > 4 ? '…' : ''}</small></button></li>`;
    }).join('')}</ul>`, t('copiarTitulo'));
  $$('[data-copiar]', capa).forEach(b => b.onclick = () => guardando(async () => {
    const actual = D().menu.filter(m => m.semana === semana);
    if (actual.length && !confirm(t('confirmSustituir'))) return;
    const origen = D().menu.filter(m => m.semana === b.dataset.copiar);
    await store.reemplazar('menu', { semana }, origen.map(({ hogar_id, ...m }) => ({ ...m, semana })));
    cerrar();
    toast(t('semanaCopiada'));
    render();
  }));
}

// Menú automático: rellena los huecos vacíos de la semana (1º y 2º de la comida, plato de la cena)
// con platos variados: evita los de las últimas semanas, prefiere favoritos y de temporada, y busca
// llegar a los mínimos diarios de hidratos, verdura y proteína. Si a un día le falta verdura, añade
// una guarnición de verdura a la cena.
function elegirPlatos(sem) {
  const menu = D().menu.filter(m => m.semana === sem);
  const usadosSemana = new Map(menu.map(m => [m.plato_id, 1]));
  const recientes = new Map();
  for (const m of D().menu) {
    const sems = Math.round((fecha(sem) - fecha(m.semana)) / (7 * 864e5));
    if (sems >= 1 && sems <= 4) recientes.set(m.plato_id, Math.min(recientes.get(m.plato_id) ?? 9, sems));
  }
  const nut = new Map(D().platos.map(p => [p.id, nutrientesPorPersona(p, D())]));
  const tempo = new Map(D().platos.map(p => [p.id, deTemporada(p, D())]));
  const min = cfg.minimos;
  const nuevas = [];
  const totalDia = dia => {
    const tot = { hc: 0, verdura: 0, proteina: 0 };
    for (const m of [...menu, ...nuevas].filter(m => m.dia === dia)) {
      const n = nut.get(m.plato_id); if (!n) continue;
      for (const k in tot) tot[k] += n[k] * racionDe(m);
    }
    return tot;
  };
  const puntuar = (p, dia) => {
    const tot = totalDia(dia);
    const n = nut.get(p.id);
    let ptos = Math.random() * 1.2;
    if (p.favorito) ptos += 1.5;
    if (tempo.get(p.id)) ptos += 0.8;
    if (usadosSemana.has(p.id)) ptos -= 6;
    const r = recientes.get(p.id);
    if (r === 1) ptos -= 2.5; else if (r === 2) ptos -= 1.2; else if (r >= 3) ptos -= 0.4;
    for (const k of ['hc', 'verdura', 'proteina']) {
      const falta = Math.max(0, min[k] - tot[k]);
      ptos += 1.5 * Math.min(n[k], falta) / (min[k] || 1);
      if (tot[k] + n[k] > 2.5 * min[k]) ptos -= 0.5; // demasiado de lo mismo
    }
    return ptos;
  };
  const elegir = (tipos, dia) => {
    const cand = D().platos.filter(p => tipos.includes(p.tipo));
    if (!cand.length) return null;
    return cand.map(p => [p, puntuar(p, dia)]).sort((a, b) => b[1] - a[1])[0][0];
  };
  const huecos = [['comida', 'primero', ['primero']], ['comida', 'segundo', ['segundo']], ['cena', 'primero', ['segundo', 'primero']]];
  for (let dia = 1; dia <= 7; dia++) {
    for (const [comida, orden, tipos] of huecos) {
      const deLaComida = menu.filter(m => m.dia === dia && m.comida === comida);
      if (deLaComida.some(m => m.sobras)) continue;
      if (deLaComida.some(m => m.orden === orden || (comida === 'comida' && tipoDe(m) === orden))) continue;
      const p = elegir(tipos, dia);
      if (!p) continue;
      nuevas.push({ semana: sem, dia, comida, orden, plato_id: p.id });
      usadosSemana.set(p.id, 1);
    }
    // Falta verdura: guarnición de verdura en la cena
    const tot = totalDia(dia);
    const cenaGuarn = [...menu, ...nuevas].filter(m => m.dia === dia && m.comida === 'cena' && esGuarn(m.orden));
    if (tot.verdura < min.verdura && !cenaGuarn.length && !menu.some(m => m.dia === dia && m.comida === 'cena')) {
      const verduras = D().platos.filter(p => p.tipo === 'guarnicion' && nut.get(p.id).verdura >= 60);
      if (verduras.length) {
        const g = verduras.map(p => [p, puntuar(p, dia)]).sort((a, b) => b[1] - a[1])[0][0];
        nuevas.push({ semana: sem, dia, comida: 'cena', orden: 'guarnicion', plato_id: g.id });
        usadosSemana.set(g.id, 1);
      }
    }
  }
  return nuevas;
}
async function proponerMenu() {
  const fijos = D().platos.filter(p => p.tipo === 'primero' || p.tipo === 'segundo');
  if (!fijos.length) return toast(t('autoSinPlatos'));
  const nuevas = elegirPlatos(semana);
  if (!nuevas.length) return toast(t('autoLleno'));
  await guardando(() => store.insert('menu', nuevas));
  editandoMenu = false;
  toast(t('autoHecho', { n: nuevas.filter(m => !esGuarn(m.orden)).length }));
  render();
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
          <select id="s-unidad" style="width:auto">${UNIDADES.filter(u => !sinCompra(u)).map(u => `<option value="${u}">${tUnidad(u)}</option>`).join('')}</select></span></label>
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

// ------------------------------------------------------------ Vista: Plato preparado (comprado ya hecho)
// No lleva ingredientes: el propio producto es su único ingrediente (1 envase para "raciones" personas)
function vistaPreparado(el, arg = '') {
  const tipoNuevo = TIPOS.find(tp => arg === `nuevo-${tp}`);
  const plato = tipoNuevo ? null : D().platos.find(p => p.id === arg);
  if (!tipoNuevo && !plato) { location.hash = '#platos'; return; }
  const pi = plato && D().plato_ingredientes.find(x => x.plato_id === plato.id);
  const ing = pi && D().ingredientes.find(i => i.id === pi.ingrediente_id);
  const tipo = plato?.tipo || tipoNuevo;
  el.innerHTML = `
    <header class="top">
      <a class="volver" href="#platos">‹ ${t('tab.platos')}</a>
      <h1>🛒 ${t('preparadoTitulo')}</h1>
    </header>
    <main>
      <p class="ayuda">${t('preparadoAyuda')}</p>
      <section class="tarjeta">
        <label class="campo"><span>${t('nombre')}</span>
          <input id="pr-nombre" value="${esc(plato?.nombre || '')}" placeholder="${t('preparadoEj')}" autocomplete="off"></label>
        <label class="fila"><span class="etq">${t('tipo')}</span>
          <select id="pr-tipo">${TIPOS.map(tp => `<option value="${tp}" ${tp === tipo ? 'selected' : ''}>${t('tipo1.' + tp)}</option>`).join('')}</select></label>
        <label class="fila"><span class="etq">${t('envasePara')}</span>
          <input id="pr-raciones" type="number" min="0.5" step="0.5" inputmode="decimal" value="${plato?.raciones || 4}" style="width:80px"></label>
        <label class="fila"><span class="etq">${t('seccion')}</span>
          <select id="pr-seccion">${SECCIONES.map(s => `<option value="${s}" ${s === (ing?.seccion || 'Refrigerados') ? 'selected' : ''}>${tSeccion(s)}</option>`).join('')}</select></label>
        <label class="fila"><span class="etq">${t('categoria')}</span>
          <select id="pr-cat"><option value="">—</option>${CATEGORIAS.map(c => `<option value="${c}" ${plato?.categoria === c ? 'selected' : ''}>${t('cat.' + c)}</option>`).join('')}</select></label>
      </section>
      <p class="ayuda">${t('preparadoRacion')}</p>
      <div class="acciones">
        <button class="boton primario" id="pr-guardar">${t('guardar')}</button>
        ${plato ? `<button class="boton peligro" id="pr-borrar">${t('borrarPlato')}</button>` : ''}
      </div>
    </main>`;
  $('#pr-guardar', el).onclick = () => guardando(async () => {
    const nombre = mayus($('#pr-nombre', el).value.trim());
    const raciones = Number(String($('#pr-raciones', el).value).replace(',', '.'));
    if (!nombre) return toast(t('faltaNombre'));
    if (!(raciones > 0)) return toast(t('racionesMal'));
    const datos = { nombre, raciones, tipo: $('#pr-tipo', el).value, categoria: $('#pr-cat', el).value || null, preparado: true };
    const seccion = $('#pr-seccion', el).value;
    sessionStorage.setItem('ms.pestana', datos.tipo);
    if (plato) {
      await store.update('platos', plato.id, datos);
      if (ing) {
        const patch = {};
        if (ing.seccion !== seccion) patch.seccion = seccion;
        // El ingrediente se llama como el plato (si nadie más lo usa)
        if (ing.nombre !== nombre && !D().plato_ingredientes.some(x => x.ingrediente_id === ing.id && x.plato_id !== plato.id)
          && !buscarIngrediente(D().ingredientes.filter(i => i.id !== ing.id), nombre)) { patch.nombre = nombre; patch.nombre_eu = null; }
        if (Object.keys(patch).length) await store.update('ingredientes', ing.id, patch);
      }
    } else {
      let ingr = buscarIngrediente(D().ingredientes, nombre);
      if (!ingr) {
        ingr = { ...ingredienteNuevo(nombre, null, 'ud', seccion), nombre_eu: nombre };
        await store.insert('ingredientes', [ingr]);
      }
      const nuevo = { id: uuid(), ...datos };
      await store.insert('platos', [nuevo]);
      await store.insert('plato_ingredientes', [{ plato_id: nuevo.id, ingrediente_id: ingr.id, cantidad: 1 }]);
    }
    toast(t('platoGuardado'));
    location.hash = '#platos';
  });
  const borrar = $('#pr-borrar', el);
  if (borrar) borrar.onclick = () => guardando(async () => {
    const usos = D().menu.filter(m => m.plato_id === plato.id).length;
    if (!confirm(t('confirmBorrar', { n: plato.nombre }) + (usos ? t('avisoUsos', { n: usos }) : ''))) return;
    await store.remove('platos', { id: plato.id });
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
    : /postre|azkenburu|desert/.test(tipoTxt) ? 'postre'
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
      <div class="chips"><button class="chip" id="solo-fav" aria-pressed="false">${emo('⭐')}${t('soloFavoritos')}</button></div>
      <div id="hace-mucho"></div>
      <div class="segmentado pestanas" role="tablist">${TIPOS.map(tp => `
        <button role="tab" data-pestana="${tp}">${t('tab.' + tp)}<span class="n" id="n-${tp}"></span></button>`).join('')}</div>
      ${TIPOS.map(tp => `
      <section class="panel" data-panel="${tp}" role="tabpanel">
        <ul class="lista-platos" id="l-${tp}"></ul>
        ${tp === 'guarnicion' ? `<a class="boton primario" href="#simple/nuevo" style="margin-top:10px">${t('nuevoSimple')}</a>` : ''}
        <a class="boton" href="#plato/nuevo-${tp}" style="margin-top:10px">${t('nuevo.' + tp)}</a>
        <a class="boton" href="#preparado/nuevo-${tp}">${emo('🛒')}${t('nuevoPreparado')}</a>
      </section>`).join('')}
      <h3 class="sub">${t('recetario')}</h3>
      <a class="boton" href="#ingredientes">${tema() ? t('ingTitulo').replace(/^\S+ /, '') : t('ingTitulo')}</a>
      <a class="boton" href="#importar" style="margin-top:10px">${t('importarRecetario')}</a>
    </main>`;
  const ingDe = p => D().plato_ingredientes.filter(pi => pi.plato_id === p.id)
    .map(pi => D().ingredientes.find(i => i.id === pi.ingrediente_id)).filter(Boolean);
  let soloFav = sessionStorage.getItem('ms.soloFav') === '1';
  const olvidados = platosOlvidados();
  $('#hace-mucho', el).innerHTML = olvidados.length ? `
    <h3 class="sub">${emo('⏳')}${t('haceMucho')}</h3>
    <ul class="lista-platos">${olvidados.map(([p, w]) => `<li><a href="#plato/${p.id}">
      <strong>${estrella(p)}${esc(p.nombre)}</strong><small>${txtHace(w)}</small></a>
      <button class="ver" data-ver="${p.id}" aria-label="${t('verPlato')}">${ICONO_VER}</button></li>`).join('')}</ul>` : '';
  $$('#hace-mucho [data-ver]', el).forEach(b => b.onclick = () => verPlato(b.dataset.ver));
  const pintar = q => {
    const nq = norm(q);
    const items = platosOrdenados().filter(p => (!soloFav || p.favorito) && (!nq || norm(p.nombre).includes(nq) || ingDe(p).some(i => norm(i.nombre).includes(nq) || norm(nombreEu(i)).includes(nq))));
    // En los temas nuevos se toca el plato para ver la receta (se edita desde ella) y la estrella lo hace favorito
    const htmlTema = lista => lista.map(p => {
      const con = `${conDibujo() ? imgPlato(p) : ''}<span class="txt"><strong>${esc(p.nombre)}${marcaHC(p)}</strong><small>${esc(ingDe(p).map(nomIng).join(', ') || t('sinIngredientes'))}</small></span>`;
      return `<li>${p.tipo === 'guarnicion' || p.preparado ? `<a class="it" href="#${p.preparado ? 'preparado' : 'plato'}/${p.id}">${con}</a>` : `<button class="it" data-ver="${p.id}">${con}</button>`}
        <button class="fav ${p.favorito ? 'si' : ''}" data-fav="${p.id}" aria-label="${t('favorito')}: ${esc(p.nombre)}" aria-pressed="${!!p.favorito}">${p.favorito ? '★' : '☆'}</button></li>`;
    }).join('') || `<li class="vacio">${t('noPlatos')}</li>`;
    const html = tema() ? htmlTema : lista => lista.map(p => `<li><a href="#${p.preparado ? 'preparado' : 'plato'}/${p.id}">
        <strong>${p.preparado ? '🛒 ' : ''}${estrella(p)}${esc(p.nombre)}${marcaHC(p)}</strong>
        <small>${esc(ingDe(p).map(nomIng).join(', ') || t('sinIngredientes'))}</small>
      </a>${p.tipo === 'guarnicion' || p.preparado ? '' : `<button class="ver" data-ver="${p.id}" aria-label="${t('verPlato')}">${ICONO_VER}</button>`}</li>`).join('') || `<li class="vacio">${t('noPlatos')}</li>`;
    for (const tp of TIPOS) {
      const l = items.filter(p => p.tipo === tp);
      $(`#l-${tp}`, el).innerHTML = html(l);
      $(`#n-${tp}`, el).textContent = nq || soloFav ? ` ${l.length}` : '';
    }
    $$('.panel [data-ver]', el).forEach(b => b.onclick = () => verPlato(b.dataset.ver));
    $$('[data-fav]', el).forEach(b => b.onclick = () => guardando(async () => {
      const p = platoPorId(b.dataset.fav);
      await store.update('platos', p.id, { favorito: !p.favorito });
      b.classList.toggle('si', !!p.favorito); b.textContent = p.favorito ? '★' : '☆'; b.setAttribute('aria-pressed', !!p.favorito);
    }));
    ponerFotos(el);
  };
  // Pestañas: primeros, segundos, guarniciones y postres
  const pestana = tp => {
    sessionStorage.setItem('ms.pestana', tp);
    $$('[data-pestana]', el).forEach(b => { b.classList.toggle('activo', b.dataset.pestana === tp); b.setAttribute('aria-selected', b.dataset.pestana === tp); });
    $$('[data-panel]', el).forEach(s => { s.hidden = s.dataset.panel !== tp; });
  };
  $$('[data-pestana]', el).forEach(b => b.onclick = () => pestana(b.dataset.pestana));
  pestana(TIPOS.includes(sessionStorage.getItem('ms.pestana')) ? sessionStorage.getItem('ms.pestana') : 'primero');
  $('#buscar', el).oninput = e => pintar(e.target.value);
  const bFav = $('#solo-fav', el);
  const marcarFav = () => { bFav.classList.toggle('activo', soloFav); bFav.setAttribute('aria-pressed', soloFav); $('#hace-mucho', el).hidden = soloFav; };
  bFav.onclick = () => { soloFav = !soloFav; sessionStorage.setItem('ms.soloFav', soloFav ? '1' : '0'); marcarFav(); pintar($('#buscar', el).value); };
  marcarFav();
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
          <select class="ing-tienda" aria-label="${t('tienda')}"><option value="">${t('tiendaAuto', { t: tTienda(tiendaPorSeccion(i.seccion)) })}</option>${TIENDAS.map(x => `<option value="${x}" ${i.tienda === x ? 'selected' : ''}>${tTienda(x)}</option>`).join('')}</select>
          <label class="ing-desp"><input type="checkbox" class="ing-despensa" ${i.despensa ? 'checked' : ''}> 🏠 ${t('despensa')}</label>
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
      const tienda = $('.ing-tienda', li).value || null;
      if (tienda !== (i.tienda || null)) patch.tienda = tienda;
      const despensa = $('.ing-despensa', li).checked;
      if (despensa !== !!i.despensa) patch.despensa = despensa;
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
        <label class="fila"><span class="etq">⭐ ${t('favorito')}</span>
          <input type="checkbox" id="favorito" class="interruptor" ${plato.favorito ? 'checked' : ''}></label>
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
      <h3 class="sub">📷 ${t('foto')}</h3>
      <div class="foto-editor">
        <img id="foto-prev" alt="" hidden>
        <label class="boton"><input type="file" id="foto-file" accept="image/*" hidden> ${t('fotoElegir')}</label>
        <button class="boton peligro" id="foto-quitar" hidden>${t('fotoQuitar')}</button>
      </div>
      <datalist id="dl-ing">${opcionesIng()}</datalist>
      <div class="acciones">
        <button class="boton primario" id="guardar">${t('guardar')}</button>
        ${nuevo ? '' : `<button class="boton peligro" id="borrar">${t('borrarPlato')}</button>`}
      </div>
    </main>`;

  // Foto: se guarda al pulsar Guardar (undefined = sin cambios, null = quitarla)
  let fotoNueva;
  const verFoto = f => { const img = $('#foto-prev', el); img.hidden = !f; if (f) img.src = f; $('#foto-quitar', el).hidden = !f; };
  if (!nuevo) store.foto(plato.id).then(f => { if (fotoNueva === undefined) verFoto(f); }).catch(() => {});
  $('#foto-file', el).onchange = async e => {
    const file = e.target.files[0];
    if (!file) return;
    try { fotoNueva = await reducirFoto(file); verFoto(fotoNueva); } catch (err) { toast(err.message); }
  };
  $('#foto-quitar', el).onclick = () => { fotoNueva = null; verFoto(null); };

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
        <select class="i-unidad"><option value="" ${f.unidad ? '' : 'selected'}>${t('unidad')}</option>${UNIDADES.map(u => `<option value="${u}" ${u === f.unidad ? 'selected' : ''}>${tUnidad(u, 1)}</option>`).join('')}</select>
        <select class="i-seccion"><option value="" ${f.seccion ? '' : 'selected'}>${t('seccion')}</option>${SECCIONES.map(s => `<option value="${s}" ${s === f.seccion ? 'selected' : ''}>${tSeccion(s)}</option>`).join('')}</select>
      </div>`;
    // "Al gusto": sin cantidad
    const verCant = () => { const g = $('.i-unidad', div).value === 'gusto'; $('.i-cant', div).hidden = g; div.classList.toggle('gusto', g); if (g) $('.i-cant', div).value = ''; };
    $('.i-unidad', div).addEventListener('change', verCant);
    // Si el ingrediente ya existe, rellenar unidad y sección
    $('.i-nombre', div).addEventListener('change', e => {
      const ex = buscarIngrediente(catalogoIngredientes(), e.target.value);
      if (ex) { $('.i-unidad', div).value = ex.unidad; $('.i-seccion', div).value = ex.seccion; verCant(); }
    });
    $('.quitar', div).onclick = () => div.remove();
    verCant();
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
      const unidad = $('.i-unidad', div).value;
      const c = unidad === 'gusto' ? 1 : Number(String($('.i-cant', div).value).replace(',', '.'));
      if (!n) continue;
      if (!(c > 0)) return toast(t('faltaCantidad', { n }));
      if (!unidad) return toast(t('faltaUnidad', { n }));
      const ex = buscarIngrediente(D().ingredientes, n);
      const k = ex ? ex.id : norm(n);
      const prev = leidas.get(k);
      leidas.set(k, { nombre: n, cantidad: unidad === 'gusto' ? 1 : (prev?.cantidad || 0) + c, unidad, seccion: $('.i-seccion', div).value || 'Otros' });
    }

    // Crear o actualizar ingredientes del catálogo
    const relaciones = [];
    const nuevos = [];
    const catalogo = catalogoIngredientes();
    for (const f of leidas.values()) {
      let ing = buscarIngrediente(D().ingredientes, f.nombre) || buscarIngrediente(nuevos, f.nombre);
      if (!ing) {
        ing = ingredienteNuevo(f.nombre, buscarIngrediente(catalogo, f.nombre), f.unidad, f.seccion);
        if (sinCompra(f.unidad)) ing.despensa = true;
        nuevos.push(ing);
      } else if (ing.unidad !== f.unidad || ing.seccion !== f.seccion) {
        await store.update('ingredientes', ing.id, { unidad: f.unidad, seccion: f.seccion, ...(sinCompra(f.unidad) ? { despensa: true } : {}) });
      }
      relaciones.push({ plato_id: plato.id, ingrediente_id: ing.id, cantidad: f.cantidad });
    }
    await store.insert('ingredientes', nuevos);
    const tipo = $('#tipo', el).value;
    const receta = $('#receta', el).value.trim() || null;
    const categoria = tipo === 'guarnicion' ? ($('#categoria', el).value || null) : null;
    const temporada = $('#temporada', el).value || null;
    const favorito = $('#favorito', el).checked;
    sessionStorage.setItem('ms.pestana', tipo);
    if (nuevo) await store.insert('platos', [{ id: plato.id, nombre, raciones, tipo, receta, categoria, temporada, favorito }]);
    else await store.update('platos', plato.id, { nombre, raciones, tipo, receta, categoria, temporada, favorito });
    if (fotoNueva !== undefined) await store.ponerFoto(plato.id, fotoNueva);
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
  for (const m of D().menu.filter(x => x.semana === semana && !x.sobras)) {
    const p = D().platos.find(x => x.id === m.plato_id);
    if (!p) continue;
    for (const pi of D().plato_ingredientes.filter(x => x.plato_id === p.id)) {
      const ing = D().ingredientes.find(i => i.id === pi.ingrediente_id);
      if (!ing) continue;
      const e = tot.get(ing.id) || { ing, cantidad: 0, platos: new Set() };
      e.cantidad += pi.cantidad * (Number(m.personas) || n) * (Number(m.racion) || 1) / p.raciones;
      e.platos.add(p.nombre);
      tot.set(ing.id, e);
    }
  }
  // Lo de la despensa va aparte. El resto, por sección del súper o por tienda.
  const enCasa = i => i.despensa || sinCompra(i.unidad);
  const despensa = [...tot.values()].filter(e => enCasa(e.ing));
  const porTienda = localStorage.getItem('ms.agrupar') === 'tienda';
  const secc = e => SECCIONES.includes(e.ing.seccion) ? e.ing.seccion : 'Otros';
  const grupos = new Map();
  for (const e of tot.values()) {
    if (enCasa(e.ing)) continue;
    const g = porTienda ? tiendaDe(e.ing) : secc(e);
    if (!grupos.has(g)) grupos.set(g, []);
    grupos.get(g).push(e);
  }
  const porNombre = (a, b) => nomIng(a.ing).localeCompare(nomIng(b.ing), getIdioma());
  const orden = porTienda ? TIENDAS : SECCIONES;
  const lista = orden.filter(g => grupos.has(g)).map(g => [g,
    grupos.get(g).sort(porTienda ? (a, b) => (SECCIONES.indexOf(secc(a)) - SECCIONES.indexOf(secc(b))) || porNombre(a, b) : porNombre)]);
  lista.despensa = despensa.sort(porNombre);
  lista.porTienda = porTienda;
  return lista;
}

// Tiendas: cada ingrediente puede tener la suya; si no, se deduce de la sección
const TIENDAS = ['Supermercado', 'Frutería', 'Carnicería', 'Pescadería', 'Panadería', 'Mercado'];
const tiendaPorSeccion = s => ({ 'Fruta y verdura': 'Frutería', Carne: 'Carnicería', 'Pescado y marisco': 'Pescadería', Panadería: 'Panadería' }[s] || 'Supermercado');
const tiendaDe = i => TIENDAS.includes(i.tienda) ? i.tienda : tiendaPorSeccion(i.seccion);
const tTienda = x => t('tienda.' + x);

function vistaLista(el) {
  // Lo marcado se guarda en la base de datos, así toda la casa ve lo que ya está cogido
  const marcados = new Set(D().lista_marcas.filter(x => x.semana === semana).map(x => x.item));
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
  const itemIng = e => item(e.ing.id, nomIng(e.ing), fmtCantidad(e.cantidad, e.ing.unidad), [...e.platos].join(', '))
    .replace('</li>', `<button class="icono a-despensa" data-despensa="${e.ing.id}" aria-label="${t('aDespensa')}" title="${t('aDespensa')}">${icoTema('casa', '🏠')}</button></li>`);
  const itemExtra = x => item(x.id, x.texto, '', '').replace('</li>', `<button class="icono quitar" data-quitar="${x.id}" aria-label="${t('quitar')}">✕</button></li>`);
  // Lo ya cogido va junto al final de la lista
  const porCoger = grupos.map(([s, items]) => [s, items.filter(e => !marcados.has(e.ing.id))]).filter(([, items]) => items.length);
  const cogidos = [...grupos.flatMap(([, items]) => items).filter(e => marcados.has(e.ing.id)).map(itemIng),
    ...extras.filter(x => marcados.has(x.id)).map(itemExtra)];

  el.innerHTML = `
    ${cabeceraSemana(t('listaCompra'))}
    <main class="${ocultar ? 'ocultar-hechos' : ''}">
      <p class="resumen">${t('resumen', { c: comidas, n: num(comensales()) })}
        <a href="#ajustes">${t('cambiar')}</a></p>
      ${grupos.length ? '' : `<p class="vacio tarjeta">${t('listaVacia')}</p>`}
      ${grupos.length || grupos.despensa.length ? `<div class="segmentado" role="group">
        <button data-agrupar="seccion" class="${grupos.porTienda ? '' : 'activo'}">${t('porSeccion')}</button>
        <button data-agrupar="tienda" class="${grupos.porTienda ? 'activo' : ''}">${t('porTienda')}</button></div>` : ''}
      ${porCoger.map(([s, items]) => `
        <section class="grupo">
          <h3>${esc(grupos.porTienda ? tTienda(s) : tSeccion(s))}</h3>
          <ul class="tarjeta">${items.map(itemIng).join('')}</ul>
        </section>`).join('')}
      ${grupos.despensa.length ? `
        <details class="grupo despensa">
          <summary>${emo('🏠')}${t('enDespensa', { n: grupos.despensa.length })}</summary>
          <p class="ayuda">${t('despensaAyuda')}</p>
          <ul class="tarjeta">${grupos.despensa.map(e => `<li class="item desp">
            <span class="txt"><span class="nom">${esc(nomIng(e.ing))}</span><small>${fmtCantidad(e.cantidad, e.ing.unidad)}</small></span>
            <button class="boton mini" data-comprar="${e.ing.id}">${t('quitarDespensa')}</button></li>`).join('')}</ul>
        </details>` : ''}
      <section class="grupo">
        <h3>${t('anadidoMano')}</h3>
        <ul class="tarjeta" id="extras">
          ${extras.filter(x => !marcados.has(x.id)).map(itemExtra).join('')}
          <li class="nuevo-extra"><form id="f-extra"><input id="extra" placeholder="${t('extraEj')}" autocomplete="off"><button class="icono" aria-label="${t('anadir')}">＋</button></form></li>
        </ul>
      </section>
      ${cogidos.length && !ocultar ? `
        <section class="grupo cogidos">
          <h3>${t('cogidos', { n: cogidos.length })}</h3>
          <ul class="tarjeta">${cogidos.join('')}</ul>
        </section>` : ''}
      <div class="acciones">
        <button class="boton primario" id="compartir">${t('compartirLista')}</button>
        <button class="boton" id="ocultar">${ocultar ? t('mostrarCogido') : t('ocultarCogido')}</button>
        <button class="boton" id="desmarcar">${t('desmarcar')}</button>
      </div>
    </main>`;

  // Repinta la lista sin mover la página, sin cerrar la despensa y sin borrar lo que se esté escribiendo
  const repintar = () => {
    if (location.hash !== '#lista' || !$('.resumen', el)) return;
    const y = scrollY, desp = $('details.despensa', el)?.open, campo = $('#extra', el);
    const texto = campo?.value, foco = document.activeElement === campo;
    render();
    if (desp) $('details.despensa')?.setAttribute('open', '');
    if (texto) $('#extra').value = texto;
    if (foco) $('#extra').focus({ preventScroll: true });
    scrollTo(0, y);
  };
  // Lo marcado baja al final cuando se deja de tocar un momento, para no mover la lista bajo el dedo
  let guardandoMarcas = 0, espera = null;
  const recolocar = () => {
    clearTimeout(espera);
    if (!guardandoMarcas) espera = setTimeout(() => { if (!guardandoMarcas && el.contains(main)) repintar(); }, 900);
  };
  const main = $('main', el);
  $$('.item[data-id]', el).forEach(li => li.addEventListener('click', async e => {
    if (e.target.closest('[data-quitar],[data-despensa]')) return;
    const id = li.dataset.id;
    const marcar = !marcados.has(id);
    marcar ? marcados.add(id) : marcados.delete(id);
    li.classList.toggle('hecho', marcar);
    clearTimeout(espera);
    guardandoMarcas++; ocupado++;
    try {
      if (marcar) await store.insert('lista_marcas', [{ semana, item: id }]);
      else await store.remove('lista_marcas', { semana, item: id });
    } catch (err) {
      marcar ? marcados.delete(id) : marcados.add(id);
      li.classList.toggle('hecho', !marcar);
      toast(t('noGuardar', { m: err.message }));
    } finally { guardandoMarcas--; ocupado--; }
    recolocar();
  }));
  $$('[data-agrupar]', el).forEach(b => b.onclick = () => { localStorage.setItem('ms.agrupar', b.dataset.agrupar); render(); });
  $$('[data-despensa]', el).forEach(b => b.onclick = e => { e.stopPropagation(); guardando(async () => {
    await store.update('ingredientes', b.dataset.despensa, { despensa: true });
    toast(t('movidoDespensa'));
    render();
  }); });
  $$('[data-comprar]', el).forEach(b => b.onclick = () => guardando(async () => {
    await store.update('ingredientes', b.dataset.comprar, { despensa: false });
    render();
  }));
  // Lista compartida: cada pocos segundos se mira si alguien de casa ha cambiado algo
  if (store.tipo === 'supabase') {
    const abierta = () => $('details.despensa', el)?.open;
    sondeo = setInterval(async () => {
      if (document.visibilityState !== 'visible' || ocupado) return;
      const escribiendo = document.activeElement?.id === 'extra' || $('#extra', el)?.value;
      try {
        if (await store.refrescarSemana(semana) && !escribiendo) {
          const y = scrollY, desp = abierta();
          render();
          scrollTo(0, y);
          if (desp) $('details.despensa')?.setAttribute('open', '');
        }
      } catch {}
    }, 4000);
  }
  $$('[data-quitar]', el).forEach(b => b.onclick = () => guardando(async () => {
    const fila = { ...extras.find(x => x.id === b.dataset.quitar) };
    await store.remove('lista_extras', { id: fila.id });
    repintar();
    toast(t('quitado', { n: fila.texto }), () => guardando(async () => {
      await store.insert('lista_extras', [fila]);
      if (location.hash === '#lista') { const y = scrollY; render(); scrollTo(0, y); }
    }));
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
  $('#desmarcar', el).onclick = () => guardando(async () => {
    const sem = semana, filas = D().lista_marcas.filter(x => x.semana === sem).map(x => ({ ...x }));
    if (!filas.length) return;
    await store.remove('lista_marcas', { semana: sem });
    render();
    toast(t('desmarcado'), () => guardando(async () => {
      await store.reemplazar('lista_marcas', { semana: sem }, filas);
      if (location.hash === '#lista') render();
    }));
  });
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
      <h3 class="sub">${t('aspecto')}</h3>
      <section class="tarjeta">
        <div class="temas" role="radiogroup" aria-label="${t('aspecto')}">${TEMAS.map(x => `
          <button role="radio" aria-checked="${x === tema()}" data-poner-tema="${x}"><span class="mini mini-${x || 'clasico'}" aria-hidden="true"><i></i><i></i><i></i></span>${t('tema.' + (x || 'clasico'))}</button>`).join('')}</div>
        <p class="ayuda">${t('aspectoAyuda')}</p>
      </section>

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
        ${['hc', 'verdura', 'proteina'].map(k => [k, ICO_NUT(k)]).map(([k, ic]) => `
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
  $$('[data-poner-tema]', el).forEach(b => b.onclick = () => { aplicarTema(b.dataset.ponerTema); render(); $('[aria-checked="true"]', el).focus({ preventScroll: true }); });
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
    if (!$('.buscador') && (!activo || !['INPUT', 'TEXTAREA'].includes(activo.tagName))) { const y = scrollY; render(); scrollTo(0, y); }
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
  addEventListener('touchstart', e => { y0 = scrollY <= 0 && !recargando && !$('.ficha-capa') ? e.touches[0].clientY : null; }, { passive: true });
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
  // Si la app llevaba abierta desde otro día, Menua vuelve al día de hoy
  let diaVisto = iso(new Date());
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState !== 'visible') return;
    if (diaVisto !== iso(new Date())) {
      diaVisto = iso(new Date());
      if (enMenu() && !editandoMenu && !$('.ficha-capa')) { semana = lunesHoy(); render(); irAHoy(); }
    }
    recargar(false);
  });
}

// ------------------------------------------------------------ Arranque
(async () => {
  history.scrollRestoration = 'manual'; // que el navegador no mueva la página después de ir a hoy
  await iniciarStore();
  render();
  irAHoy();
  // Tocar «Menua» estando ya en Menua también lleva a hoy
  $('nav.tabs [data-tab="menu"]').addEventListener('click', () => { if (enMenu() && !editandoMenu) { semana = lunesHoy(); render(); irAHoy(); } });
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
