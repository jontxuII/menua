import { LocalStore, SupabaseStore, uuid } from './store.js';
import { SUPABASE_URL, SUPABASE_KEY } from './config.js';

// ------------------------------------------------------------ Constantes
// Orden aproximado de un recorrido por el supermercado
export const SECCIONES = [
  'Fruta y verdura', 'Panadería', 'Charcutería y quesos', 'Carne', 'Pescado y marisco',
  'Refrigerados', 'Lácteos y huevos', 'Despensa', 'Congelados', 'Bebidas',
  'Droguería y limpieza', 'Otros',
];
const UNIDADES = ['g', 'ml', 'ud'];
const DIAS = ['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado', 'Domingo'];
const COMIDAS = ['comida', 'cena'];

// ------------------------------------------------------------ Utilidades
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const norm = s => String(s).trim().toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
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
const mes = d => d.toLocaleDateString('es-ES', { month: 'short' }).replace('.', '');
function fmtSemana(s) {
  const a = fecha(s), b = fecha(addDias(s, 6));
  return a.getMonth() === b.getMonth()
    ? `${a.getDate()} – ${b.getDate()} ${mes(b)}`
    : `${a.getDate()} ${mes(a)} – ${b.getDate()} ${mes(b)}`;
}

function fmtCantidad(q, u) {
  if (u === 'ud') return `${Math.ceil(q - 1e-9)} ud`;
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
const guardarCfg = () => localStorage.setItem(CFG_KEY, JSON.stringify(cfg));
const comensales = () => cfg.adultos + cfg.ninos * cfg.factorNino;

let store;
let semana = semanaInicial();
const D = () => store.data;

async function iniciarStore() {
  if (cfg.sbUrl && cfg.sbKey && cfg.session) {
    try {
      const s = new SupabaseStore(cfg, ses => { cfg.session = ses; guardarCfg(); });
      await s.load();
      store = s;
      return;
    } catch (e) {
      toast(`Sin conexión con Supabase: ${e.message}`);
    }
  }
  store = new LocalStore();
  await store.load();
}

async function guardando(fn) {
  try { await fn(); }
  catch (e) { console.error(e); toast(`No se pudo guardar: ${e.message}`); }
}

// ------------------------------------------------------------ Router
const vistas = { menu: vistaMenu, platos: vistaPlatos, plato: vistaPlato, lista: vistaLista, ajustes: vistaAjustes };

function render() {
  const [ruta, arg] = (location.hash.slice(1) || 'menu').split('/');
  const v = vistas[ruta] || vistaMenu;
  $$('nav.tabs a').forEach(a => a.classList.toggle('activo', a.dataset.tab === (ruta === 'plato' ? 'platos' : ruta)));
  $('#modo').textContent = store.tipo === 'supabase' ? '☁︎' : '';
  v($('#vista'), arg);
  window.scrollTo(0, 0);
}
window.addEventListener('hashchange', render);

function cabeceraSemana(titulo) {
  return `
    <header class="top">
      <h1>${titulo}</h1>
      <div class="semana">
        <button class="icono" data-sem="-1" aria-label="Semana anterior">‹</button>
        <span>${fmtSemana(semana)}</span>
        <button class="icono" data-sem="1" aria-label="Semana siguiente">›</button>
      </div>
    </header>`;
}
function enlazarSemana(el) {
  $$('[data-sem]', el).forEach(b => b.onclick = () => { semana = addDias(semana, 7 * Number(b.dataset.sem)); render(); });
}

const platosOrdenados = () => [...D().platos].sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'));

// ------------------------------------------------------------ Vista: Menú
function vistaMenu(el) {
  const menu = D().menu.filter(m => m.semana === semana);
  const opciones = platosOrdenados().map(p => `<option value="${p.id}">${esc(p.nombre)}</option>`).join('');
  const hoy = iso(new Date());
  el.innerHTML = `
    ${cabeceraSemana('Menú')}
    <main>
      ${DIAS.map((dia, i) => {
        const f = addDias(semana, i);
        return `
        <section class="tarjeta dia ${f === hoy ? 'hoy' : ''}">
          <h2>${dia} <small>${fecha(f).getDate()} ${mes(fecha(f))}</small></h2>
          ${COMIDAS.map(c => `
            <label class="fila">
              <span class="etq">${c === 'comida' ? 'Comida' : 'Cena'}</span>
              <select data-dia="${i + 1}" data-comida="${c}">
                <option value="">—</option>${opciones}
              </select>
            </label>`).join('')}
        </section>`;
      }).join('')}
      <div class="acciones">
        <a class="boton primario" href="#lista">🛒 Ver lista de la compra</a>
        <button class="boton" id="copiar">Copiar menú de la semana anterior</button>
        <button class="boton peligro" id="vaciar">Vaciar esta semana</button>
      </div>
    </main>`;

  for (const m of menu) {
    const s = $(`select[data-dia="${m.dia}"][data-comida="${m.comida}"]`, el);
    if (s) s.value = m.plato_id;
  }
  $$('select[data-dia]', el).forEach(s => s.onchange = () => guardando(async () => {
    const clave = { semana, dia: Number(s.dataset.dia), comida: s.dataset.comida };
    await store.remove('menu', clave);
    if (s.value) await store.insert('menu', [{ ...clave, plato_id: s.value }]);
  }));
  $('#copiar', el).onclick = () => guardando(async () => {
    const ant = D().menu.filter(m => m.semana === addDias(semana, -7));
    if (!ant.length) return toast('La semana anterior está vacía');
    if (menu.length && !confirm('Se sustituirá el menú de esta semana. ¿Continuar?')) return;
    await store.remove('menu', { semana });
    await store.insert('menu', ant.map(m => ({ ...m, semana })));
    render();
  });
  $('#vaciar', el).onclick = () => guardando(async () => {
    if (!menu.length || !confirm('¿Vaciar el menú de esta semana?')) return;
    await store.remove('menu', { semana });
    render();
  });
  enlazarSemana(el);
}

// ------------------------------------------------------------ Vista: Platos
function vistaPlatos(el) {
  el.innerHTML = `
    <header class="top"><h1>Platos</h1></header>
    <main>
      <input type="search" id="buscar" placeholder="Buscar plato o ingrediente…" autocomplete="off">
      <ul class="lista-platos" id="lp"></ul>
      <div class="acciones"><a class="boton primario" href="#plato/nuevo">＋ Nuevo plato</a></div>
    </main>`;
  const pintar = q => {
    const nq = norm(q);
    const ingDe = p => D().plato_ingredientes.filter(pi => pi.plato_id === p.id)
      .map(pi => D().ingredientes.find(i => i.id === pi.ingrediente_id)).filter(Boolean);
    const items = platosOrdenados().filter(p => !nq || norm(p.nombre).includes(nq) || ingDe(p).some(i => norm(i.nombre).includes(nq)));
    $('#lp', el).innerHTML = items.map(p => {
      const ings = ingDe(p);
      return `<li><a href="#plato/${p.id}">
        <strong>${esc(p.nombre)}</strong>
        <small>${esc(ings.map(i => i.nombre).join(', ') || 'Sin ingredientes')}</small>
      </a></li>`;
    }).join('') || '<li class="vacio">No hay platos</li>';
  };
  $('#buscar', el).oninput = e => pintar(e.target.value);
  pintar('');
}

// ------------------------------------------------------------ Vista: Editar plato
function vistaPlato(el, id) {
  const nuevo = id === 'nuevo';
  const plato = nuevo ? { id: uuid(), nombre: '', raciones: 4 } : D().platos.find(p => p.id === id);
  if (!plato) { location.hash = '#platos'; return; }
  const filas = nuevo ? [] : D().plato_ingredientes.filter(pi => pi.plato_id === plato.id).map(pi => {
    const i = D().ingredientes.find(x => x.id === pi.ingrediente_id);
    return { nombre: i.nombre, cantidad: pi.cantidad, unidad: i.unidad, seccion: i.seccion };
  });

  el.innerHTML = `
    <header class="top">
      <a class="volver" href="#platos">‹ Platos</a>
      <h1>${nuevo ? 'Nuevo plato' : 'Editar plato'}</h1>
    </header>
    <main>
      <section class="tarjeta">
        <label class="campo"><span>Nombre</span>
          <input id="nombre" value="${esc(plato.nombre)}" placeholder="Ej.: Lentejas con chorizo" autocomplete="off"></label>
        <label class="campo"><span>Las cantidades son para</span>
          <span class="con-sufijo"><input id="raciones" type="number" min="1" step="1" inputmode="numeric" value="${plato.raciones}"> raciones</span></label>
      </section>
      <h3 class="sub">Ingredientes</h3>
      <p class="ayuda">No hace falta poner aceite, sal ni especias si siempre los tienes en casa.</p>
      <div id="filas"></div>
      <button class="boton" id="anadir">＋ Añadir ingrediente</button>
      <datalist id="dl-ing">${D().ingredientes.map(i => `<option value="${esc(i.nombre)}">`).join('')}</datalist>
      <div class="acciones">
        <button class="boton primario" id="guardar">Guardar</button>
        ${nuevo ? '' : '<button class="boton peligro" id="borrar">Borrar plato</button>'}
      </div>
    </main>`;

  const cont = $('#filas', el);
  const addFila = (f = { nombre: '', cantidad: '', unidad: 'g', seccion: 'Fruta y verdura' }) => {
    const div = document.createElement('div');
    div.className = 'tarjeta fila-ing';
    div.innerHTML = `
      <div class="l1">
        <input class="i-nombre" list="dl-ing" placeholder="Ingrediente" value="${esc(f.nombre)}" autocomplete="off">
        <button class="icono quitar" aria-label="Quitar">✕</button>
      </div>
      <div class="l2">
        <input class="i-cant" type="number" min="0" step="any" inputmode="decimal" placeholder="Cantidad" value="${f.cantidad}">
        <select class="i-unidad">${UNIDADES.map(u => `<option ${u === f.unidad ? 'selected' : ''}>${u}</option>`).join('')}</select>
        <select class="i-seccion">${SECCIONES.map(s => `<option ${s === f.seccion ? 'selected' : ''}>${s}</option>`).join('')}</select>
      </div>`;
    // Si el ingrediente ya existe, rellenar unidad y sección
    $('.i-nombre', div).addEventListener('change', e => {
      const ex = D().ingredientes.find(i => norm(i.nombre) === norm(e.target.value));
      if (ex) { $('.i-unidad', div).value = ex.unidad; $('.i-seccion', div).value = ex.seccion; }
    });
    $('.quitar', div).onclick = () => div.remove();
    cont.append(div);
    return div;
  };
  filas.forEach(addFila);
  if (nuevo) addFila();
  $('#anadir', el).onclick = () => $('.i-nombre', addFila()).focus();

  $('#guardar', el).onclick = () => guardando(async () => {
    const nombre = $('#nombre', el).value.trim();
    const raciones = Number($('#raciones', el).value);
    if (!nombre) return toast('Ponle un nombre al plato');
    if (!(raciones > 0)) return toast('Las raciones tienen que ser mayor que 0');

    // Leer filas y agrupar repetidos
    const leidas = new Map();
    for (const div of $$('.fila-ing', cont)) {
      const n = $('.i-nombre', div).value.trim();
      const c = Number(String($('.i-cant', div).value).replace(',', '.'));
      if (!n) continue;
      if (!(c > 0)) return toast(`Falta la cantidad de «${n}»`);
      const k = norm(n);
      const prev = leidas.get(k);
      leidas.set(k, { nombre: n, cantidad: (prev?.cantidad || 0) + c, unidad: $('.i-unidad', div).value, seccion: $('.i-seccion', div).value });
    }

    // Crear o actualizar ingredientes del catálogo
    const relaciones = [];
    const nuevos = [];
    for (const [k, f] of leidas) {
      let ing = D().ingredientes.find(i => norm(i.nombre) === k);
      if (!ing) {
        ing = { id: uuid(), nombre: f.nombre.charAt(0).toUpperCase() + f.nombre.slice(1), unidad: f.unidad, seccion: f.seccion };
        nuevos.push(ing);
      } else if (ing.unidad !== f.unidad || ing.seccion !== f.seccion) {
        await store.update('ingredientes', ing.id, { unidad: f.unidad, seccion: f.seccion });
      }
      relaciones.push({ plato_id: plato.id, ingrediente_id: ing.id, cantidad: f.cantidad });
    }
    await store.insert('ingredientes', nuevos);
    if (nuevo) await store.insert('platos', [{ id: plato.id, nombre, raciones }]);
    else await store.update('platos', plato.id, { nombre, raciones });
    await store.remove('plato_ingredientes', { plato_id: plato.id });
    await store.insert('plato_ingredientes', relaciones);
    toast('Plato guardado');
    location.hash = '#platos';
  });

  if (!nuevo) $('#borrar', el).onclick = () => guardando(async () => {
    const usos = D().menu.filter(m => m.plato_id === plato.id).length;
    const aviso = usos ? `\nSe quitará también de ${usos} comida(s) del menú.` : '';
    if (!confirm(`¿Borrar «${plato.nombre}»?${aviso}`)) return;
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
      e.cantidad += pi.cantidad * n / p.raciones;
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
    .map(s => [s, grupos.get(s).sort((a, b) => a.ing.nombre.localeCompare(b.ing.nombre, 'es'))]);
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
    ${cabeceraSemana('Lista de la compra')}
    <main class="${ocultar ? 'ocultar-hechos' : ''}">
      <p class="resumen">${comidas} comida(s) planificada(s) · para ${num(comensales())} raciones
        <a href="#ajustes">cambiar</a></p>
      ${grupos.length ? '' : '<p class="vacio tarjeta">No hay platos en el menú de esta semana. <a href="#menu">Planifica el menú</a>.</p>'}
      ${grupos.map(([s, items]) => `
        <section class="grupo">
          <h3>${esc(s)}</h3>
          <ul class="tarjeta">${items.map(e => item(e.ing.id, e.ing.nombre, fmtCantidad(e.cantidad, e.ing.unidad), [...e.platos].join(', '))).join('')}</ul>
        </section>`).join('')}
      <section class="grupo">
        <h3>Añadido a mano</h3>
        <ul class="tarjeta" id="extras">
          ${extras.map(x => item(x.id, x.texto, '', '').replace('</li>', `<button class="icono quitar" data-quitar="${x.id}" aria-label="Quitar">✕</button></li>`)).join('')}
          <li class="nuevo-extra"><form id="f-extra"><input id="extra" placeholder="Leche, papel de cocina…" autocomplete="off"><button class="icono" aria-label="Añadir">＋</button></form></li>
        </ul>
      </section>
      <div class="acciones">
        <button class="boton primario" id="compartir">Compartir lista</button>
        <button class="boton" id="ocultar">${ocultar ? 'Mostrar' : 'Ocultar'} lo ya cogido</button>
        <button class="boton" id="desmarcar">Desmarcar todo</button>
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
    const lineas = [`🛒 Compra semana ${fmtSemana(semana)}`];
    for (const [s, items] of grupos) {
      const pend = items.filter(e => !marcados.has(e.ing.id));
      if (!pend.length) continue;
      lineas.push('', `*${s}*`, ...pend.map(e => `• ${e.ing.nombre} — ${fmtCantidad(e.cantidad, e.ing.unidad)}`));
    }
    const pendExtras = extras.filter(x => !marcados.has(x.id));
    if (pendExtras.length) lineas.push('', '*Otros*', ...pendExtras.map(x => `• ${x.texto}`));
    const text = lineas.join('\n');
    try {
      if (navigator.share) await navigator.share({ text });
      else { await navigator.clipboard.writeText(text); toast('Lista copiada al portapapeles'); }
    } catch (e) { if (e.name !== 'AbortError') toast('No se pudo compartir'); }
  };
  enlazarSemana(el);
}

// ------------------------------------------------------------ Vista: Ajustes
function vistaAjustes(el) {
  const conectado = store.tipo === 'supabase';
  el.innerHTML = `
    <header class="top"><h1>Ajustes</h1></header>
    <main>
      <h3 class="sub">En casa somos</h3>
      <section class="tarjeta">
        <label class="fila"><span class="etq">Adultos</span><input id="adultos" type="number" min="0" step="1" inputmode="numeric" value="${cfg.adultos}"></label>
        <label class="fila"><span class="etq">Niños</span><input id="ninos" type="number" min="0" step="1" inputmode="numeric" value="${cfg.ninos}"></label>
        <label class="fila"><span class="etq">Un niño come como</span><span class="con-sufijo"><input id="factor" type="number" min="0" max="1.5" step="0.05" inputmode="decimal" value="${cfg.factorNino}"> adultos</span></label>
        <p class="ayuda">Total: <strong id="total">${num(comensales())}</strong> raciones por comida. Las cantidades de las recetas se ajustan a este número.</p>
      </section>

      <h3 class="sub">Dónde se guardan los datos</h3>
      <section class="tarjeta">
        ${conectado
          ? `<p>☁︎ Conectado a Supabase como <strong>${esc(cfg.session?.email)}</strong>. Los datos se comparten entre todos los dispositivos donde entres con esa cuenta.</p>
             <button class="boton" id="desconectar">Desconectar (volver a modo local)</button>`
          : `<p>📱 Ahora mismo los datos se guardan <strong>solo en este dispositivo</strong>. Conecta Supabase para tenerlos en la nube y compartirlos.</p>
             <label class="campo"><span>URL del proyecto</span><input id="sb-url" placeholder="https://xxxx.supabase.co" value="${esc(cfg.sbUrl)}" autocapitalize="off" autocomplete="off"></label>
             <label class="campo"><span>Clave pública (anon key)</span><input id="sb-key" value="${esc(cfg.sbKey)}" autocapitalize="off" autocomplete="off"></label>
             <label class="campo"><span>Email</span><input id="sb-email" type="email" autocomplete="username" autocapitalize="off"></label>
             <label class="campo"><span>Contraseña</span><input id="sb-pass" type="password" autocomplete="current-password"></label>
             <button class="boton primario" id="conectar">Conectar</button>`}
      </section>

      <h3 class="sub">Copia de seguridad</h3>
      <section class="tarjeta">
        <button class="boton" id="exportar">Descargar copia (JSON)</button>
        ${conectado ? '' : '<label class="boton">Restaurar copia…<input type="file" id="importar" accept="application/json" hidden></label>'}
      </section>

      <h3 class="sub">Instalar en el iPhone</h3>
      <section class="tarjeta"><p class="ayuda">En Safari, pulsa <strong>Compartir</strong> (el cuadrado con la flecha) → <strong>Añadir a pantalla de inicio</strong>.</p></section>
    </main>`;

  const actualizar = () => {
    cfg.adultos = Math.max(0, Number($('#adultos', el).value) || 0);
    cfg.ninos = Math.max(0, Number($('#ninos', el).value) || 0);
    cfg.factorNino = Math.max(0, Number(String($('#factor', el).value).replace(',', '.')) || 0);
    guardarCfg();
    $('#total', el).textContent = num(comensales());
  };
  ['#adultos', '#ninos', '#factor'].forEach(s => $(s, el).oninput = actualizar);

  if (conectado) {
    $('#desconectar', el).onclick = async () => {
      if (!confirm('Se cerrará la sesión y la app volverá a usar los datos guardados en este dispositivo. Los datos de Supabase no se borran.')) return;
      cfg.session = null; guardarCfg();
      store = new LocalStore(); await store.load();
      render();
    };
  } else {
    $('#conectar', el).onclick = async () => {
      const url = $('#sb-url', el).value.trim(), key = $('#sb-key', el).value.trim();
      const email = $('#sb-email', el).value.trim(), pass = $('#sb-pass', el).value;
      if (!url || !key || !email || !pass) return toast('Rellena los cuatro campos');
      const btn = $('#conectar', el);
      btn.disabled = true; btn.textContent = 'Conectando…';
      try {
        const session = await SupabaseStore.login(url, key, email, pass);
        Object.assign(cfg, { sbUrl: url, sbKey: key, session }); guardarCfg();
        const remoto = new SupabaseStore(cfg, ses => { cfg.session = ses; guardarCfg(); });
        await remoto.load();
        if (remoto.vacia && !store.vacia &&
            confirm('La base de datos de Supabase está vacía. ¿Subir los platos y menús que tienes en este dispositivo?')) {
          await remoto.replaceAll(store.data);
        }
        store = remoto;
        toast('Conectado a Supabase');
        render();
      } catch (e) {
        toast(`No se pudo conectar: ${e.message}`);
        btn.disabled = false; btn.textContent = 'Conectar';
      }
    };
    $('#importar', el).onchange = async e => {
      const f = e.target.files[0];
      if (!f) return;
      try {
        const data = JSON.parse(await f.text());
        if (!Array.isArray(data.platos)) throw new Error('formato no válido');
        if (!confirm('Se sustituirán todos los datos de este dispositivo por los de la copia. ¿Continuar?')) return;
        await store.replaceAll(data);
        toast('Copia restaurada');
        render();
      } catch (err) { toast(`No se pudo leer la copia: ${err.message}`); }
    };
  }
  $('#exportar', el).onclick = () => {
    const blob = new Blob([JSON.stringify(store.data, null, 2)], { type: 'application/json' });
    const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(blob), download: `menu-semanal-${iso(new Date())}.json` });
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  };
}

// ------------------------------------------------------------ Arranque
(async () => {
  await iniciarStore();
  render();
  if ('serviceWorker' in navigator && location.protocol !== 'file:') {
    navigator.serviceWorker.register('sw.js').catch(() => {});
  }
})();
