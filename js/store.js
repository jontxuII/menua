// Capa de datos: misma interfaz para guardar en el dispositivo (LocalStore)
// o en Supabase (SupabaseStore). Los datos se mantienen en memoria en `data`.

import { t } from './i18n.js';

export const TABLAS = ['ingredientes', 'platos', 'plato_ingredientes', 'menu', 'lista_extras', 'lista_marcas'];

// Columnas añadidas después: la app sigue funcionando aunque aún no existan en la base de datos
const OPCIONALES = ['nombre_eu', 'despensa', 'tienda', 'favorito', 'sobras', 'preparado', 'personas'];

export function uuid() {
  if (globalThis.crypto?.randomUUID) return crypto.randomUUID();
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, c => {
    const r = (Math.random() * 16) | 0;
    return (c === 'x' ? r : (r & 0x3) | 0x8).toString(16);
  });
}

const vacio = () => Object.fromEntries(TABLAS.map(t => [t, []]));

class BaseStore {
  data = vacio();
  _match(row, f) { return Object.entries(f).every(([k, v]) => row[k] === v); }
  _ins(t, rows) { this.data[t].push(...rows); }
  _upd(t, id, patch) { const r = this.data[t].find(x => x.id === id); if (r) Object.assign(r, patch); }
  _del(t, f) { this.data[t] = this.data[t].filter(r => !this._match(r, f)); }
  // Sustituye las filas que cumplen el filtro por otras. Antes guarda una copia de seguridad
  // en el dispositivo (ms.respaldo) y, si algo falla en la nube, vuelve a poner las de antes.
  async reemplazar(t, f, nuevas) {
    const viejas = this.data[t].filter(r => this._match(r, f)).map(r => ({ ...r }));
    try { localStorage.setItem('ms.respaldo', JSON.stringify({ fecha: new Date().toISOString(), tabla: t, filas: viejas })); } catch {}
    await this.remove(t, f);
    try {
      await this.insert(t, nuevas);
    } catch (e) {
      try { await this.insert(t, viejas); } catch (e2) { console.error('No se pudo restaurar', e2); }
      throw e;
    }
  }
  // Filas antiguas (antes de primer/segundo plato y guarniciones)
  _normalizar() {
    for (const m of this.data.menu) m.orden ||= 'primero';
    for (const p of this.data.platos) if (!p.tipo || p.tipo === 'plato') p.tipo = 'segundo';
  }
  get vacia() { return this.data.platos.length === 0 && this.data.ingredientes.length === 0; }
}

// ---------------------------------------------------------------- Local
export class LocalStore extends BaseStore {
  tipo = 'local';
  key = 'ms.data';
  async load() {
    const raw = localStorage.getItem(this.key);
    this.data = raw ? { ...vacio(), ...JSON.parse(raw) } : datosEjemplo();
    this._normalizar();
    this._save();
  }
  _save() { localStorage.setItem(this.key, JSON.stringify(this.data)); }
  async insert(t, rows) { this._ins(t, rows); this._save(); }
  async update(t, id, patch) { this._upd(t, id, patch); this._save(); }
  async remove(t, f) {
    this._del(t, f);
    // Borrados en cascada, como hace la base de datos
    if (t === 'platos' && f.id) { this._del('plato_ingredientes', { plato_id: f.id }); this._del('menu', { plato_id: f.id }); }
    if (t === 'ingredientes' && f.id) this._del('plato_ingredientes', { ingrediente_id: f.id });
    if (t === 'platos' && f.id) this.ponerFoto(f.id, null);
    this._save();
  }
  // Fotos de los platos (aparte de los datos)
  _fotos() { try { return JSON.parse(localStorage.getItem('ms.fotos') || '{}'); } catch { return {}; } }
  async foto(platoId) { return this._fotos()[platoId] || null; }
  async ponerFoto(platoId, foto) {
    const f = this._fotos();
    if (foto) f[platoId] = foto; else delete f[platoId];
    localStorage.setItem('ms.fotos', JSON.stringify(f));
  }
  async conFoto() { return new Set(Object.keys(this._fotos())); }
  // En el dispositivo no hay nada que traer de fuera
  async refrescarSemana() { return false; }
  async replaceAll(data) { this.data = { ...vacio(), ...data }; this._normalizar(); this._save(); }
}

// ------------------------------------------------------------- Supabase
export class SupabaseStore extends BaseStore {
  tipo = 'supabase';
  constructor(cfg, onSession) {
    super();
    this.url = cfg.sbUrl.replace(/\/+$/, '');
    this.key = cfg.sbKey;
    this.session = cfg.session;
    this.onSession = onSession; // para guardar el token renovado
  }

  static async login(url, key, email, password) {
    url = url.replace(/\/+$/, '');
    const r = await fetch(`${url}/auth/v1/token?grant_type=password`, {
      method: 'POST',
      headers: { apikey: key, 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password }),
    });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(j.error_description || j.msg || j.message || `Error ${r.status}`);
    return sesion(j, email);
  }

  // Crea una cuenta. Si Supabase no pide confirmar el email, devuelve la sesión;
  // si la pide, devuelve null (hay que confirmar y luego iniciar sesión).
  static async signup(url, key, email, password) {
    url = url.replace(/\/+$/, '');
    const r = await fetch(`${url}/auth/v1/signup`, {
      method: 'POST',
      headers: { apikey: key, 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password }),
    });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(j.error_description || j.msg || j.message || `Error ${r.status}`);
    return j.access_token ? sesion(j, email) : null;
  }

  // Llama a una función de la base de datos (supabase.sql)
  async rpc(fn, args = {}) {
    const r = await fetch(`${this.url}/rest/v1/rpc/${fn}`, {
      method: 'POST',
      headers: { apikey: this.key, Authorization: `Bearer ${await this._token()}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(args),
    });
    const j = await r.json().catch(() => null);
    if (!r.ok) throw new Error(j?.message || `Error ${r.status} en ${fn}`);
    return j;
  }

  async _token() {
    if (!this.session) throw new Error(t('noSesion'));
    if (Date.now() / 1000 < this.session.expires_at - 60) return this.session.access_token;
    const r = await fetch(`${this.url}/auth/v1/token?grant_type=refresh_token`, {
      method: 'POST',
      headers: { apikey: this.key, 'Content-Type': 'application/json' },
      body: JSON.stringify({ refresh_token: this.session.refresh_token }),
    });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(t('sesionCaducada'));
    this.session = sesion(j, this.session.email);
    this.onSession?.(this.session);
    return this.session.access_token;
  }

  async _req(method, path, body) {
    const r = await fetch(`${this.url}/rest/v1/${path}`, {
      method,
      headers: {
        apikey: this.key,
        Authorization: `Bearer ${await this._token()}`,
        'Content-Type': 'application/json',
        Prefer: 'return=minimal',
      },
      body: body ? JSON.stringify(body) : undefined,
    });
    if (!r.ok) {
      const j = await r.json().catch(() => ({}));
      throw new Error(j.message || `Error ${r.status} en ${path}`);
    }
    return r.status === 204 || method !== 'GET' ? null : r.json();
  }

  _filtro(f) {
    return Object.entries(f).map(([k, v]) => `${k}=eq.${encodeURIComponent(v)}`).join('&');
  }

  async load() {
    // Hogar y miembros (si la base no tiene aún las tablas de casas, se sigue sin ellos)
    try {
      await this.rpc('asegurar_hogar');
      this.miembros = await this._req('GET', 'miembros?select=user_id,email&order=email');
    } catch (e) {
      if (!/asegurar_hogar|miembros|404|PGRST/.test(e.message)) throw e;
      this.miembros = null;
    }
    // lista_marcas puede no existir si aún no se ha ejecutado el supabase.sql nuevo
    const res = await Promise.all(TABLAS.map(t => this._req('GET', `${t}?select=*`).catch(e => {
      if (t !== 'lista_marcas') throw e;
      this.sinMarcas = true;
      return [];
    })));
    this.data = Object.fromEntries(TABLAS.map((t, i) => [t, res[i]]));
    for (const p of this.data.platos) p.raciones = Number(p.raciones);
    for (const pi of this.data.plato_ingredientes) pi.cantidad = Number(pi.cantidad);
    this._normalizar();
  }
  // La API exige que todas las filas de un envío tengan las mismas columnas: se agrupan por
  // columnas y no se envía hogar_id (lo pone la base de datos).
  async insert(t, rows) {
    const grupos = new Map();
    for (const r of rows) {
      const { hogar_id, ...limpia } = r;
      const k = Object.keys(limpia).sort().join(',');
      if (!grupos.has(k)) grupos.set(k, []);
      grupos.get(k).push(limpia);
    }
    if (!(t === 'lista_marcas' && this.sinMarcas))
      for (const g of grupos.values()) await this._sinColumnas(g, b => this._req('POST', t, b));
    this._ins(t, rows);
  }
  async update(t, id, patch) {
    await this._sinColumnas(patch, b => Object.keys(b).length ? this._req('PATCH', `${t}?id=eq.${id}`, b) : null);
    this._upd(t, id, patch);
  }
  // Columnas nuevas: si aún no se ha ejecutado el supabase.sql que las crea, se envía sin ellas
  // (se quedan solo en este dispositivo hasta recargar).
  async _sinColumnas(body, enviar) {
    this.faltan ||= new Set();
    const quitar = x => Object.fromEntries(Object.entries(x).filter(([k]) => !this.faltan.has(k)));
    const limpiar = b => Array.isArray(b) ? b.map(quitar) : quitar(b);
    for (let intento = 0; ; intento++) {
      try { return await enviar(limpiar(body)); } catch (e) {
        const col = /'(\w+)' column/.exec(e.message)?.[1];
        if (!col || !OPCIONALES.includes(col) || this.faltan.has(col) || intento > 5) throw e;
        this.faltan.add(col);
      }
    }
  }
  async remove(t, f) {
    if (t === 'lista_marcas' && this.sinMarcas) return this._del(t, f);
    await this._req('DELETE', `${t}?${this._filtro(f)}`);
    this._del(t, f);
    if (t === 'platos' && f.id) { this._del('plato_ingredientes', { plato_id: f.id }); this._del('menu', { plato_id: f.id }); }
    if (t === 'ingredientes' && f.id) this._del('plato_ingredientes', { ingrediente_id: f.id });
  }
  // Ids de los platos que tienen foto (se pregunta una vez; después lo mantiene ponerFoto)
  conFoto() {
    return this._conFoto ||= this._req('GET', 'platos_fotos?select=plato_id').then(l => new Set(l.map(x => x.plato_id)))
      .catch(() => { this._conFoto = null; return new Set(); });
  }
  // Fotos: se piden al abrir un plato y se guardan en memoria
  async foto(platoId) {
    this.cacheFotos ||= new Map();
    if (!this.cacheFotos.has(platoId)) {
      const r = await this._req('GET', `platos_fotos?select=foto&plato_id=eq.${platoId}`).catch(() => []);
      this.cacheFotos.set(platoId, r[0]?.foto || null);
    }
    return this.cacheFotos.get(platoId);
  }
  async ponerFoto(platoId, foto) {
    this.cacheFotos ||= new Map();
    await this._req('DELETE', `platos_fotos?plato_id=eq.${platoId}`);
    if (foto) await this._req('POST', 'platos_fotos', { plato_id: platoId, foto });
    this.cacheFotos.set(platoId, foto);
    if (this._conFoto) { const s = await this._conFoto; if (foto) s.add(platoId); else s.delete(platoId); }
  }
  // Trae de nuevo el menú, lo añadido a mano y lo marcado de una semana (lo que puede
  // cambiar otra persona de la casa mientras se hace la compra). Devuelve si ha cambiado algo.
  async refrescarSemana(semana) {
    const tablas = ['menu', 'lista_extras', ...(this.sinMarcas ? [] : ['lista_marcas'])];
    const res = await Promise.all(tablas.map(t => this._req('GET', `${t}?select=*&semana=eq.${semana}`)));
    let cambio = false;
    tablas.forEach((t, i) => {
      const antes = this.data[t].filter(r => r.semana === semana);
      const clave = rows => JSON.stringify(rows.map(r => JSON.stringify(Object.entries(r).sort())).sort());
      if (clave(antes) === clave(res[i])) return;
      cambio = true;
      this.data[t] = [...this.data[t].filter(r => r.semana !== semana), ...res[i]];
    });
    if (cambio) this._normalizar();
    return cambio;
  }
  // Sube todos los datos (p. ej. los del modo local) a una base vacía
  async replaceAll(data) {
    for (const t of TABLAS) await this.insert(t, data[t] || []);
  }
}

function sesion(j, email) {
  return {
    access_token: j.access_token,
    refresh_token: j.refresh_token,
    expires_at: j.expires_at || Math.floor(Date.now() / 1000) + (j.expires_in || 3600),
    email,
  };
}

// --------------------------------------------------- Datos de ejemplo
// Cantidades para 4 raciones. Aceite, sal y especias no se incluyen
// (se suponen en la despensa).
function datosEjemplo() {
  const d = vacio();
  const ing = {};
  const I = (nombre, unidad, seccion) => {
    const r = { id: uuid(), nombre, unidad, seccion };
    ing[nombre] = r; d.ingredientes.push(r);
  };
  I('Patata', 'g', 'Fruta y verdura');
  I('Cebolla', 'ud', 'Fruta y verdura');
  I('Zanahoria', 'ud', 'Fruta y verdura');
  I('Pimiento verde', 'ud', 'Fruta y verdura');
  I('Calabacín', 'ud', 'Fruta y verdura');
  I('Tomate', 'ud', 'Fruta y verdura');
  I('Lechuga', 'ud', 'Fruta y verdura');
  I('Limón', 'ud', 'Fruta y verdura');
  I('Plátano', 'ud', 'Fruta y verdura');
  I('Chorizo', 'g', 'Charcutería y quesos');
  I('Jamón cocido', 'g', 'Charcutería y quesos');
  I('Queso rallado', 'g', 'Charcutería y quesos');
  I('Mozzarella', 'g', 'Charcutería y quesos');
  I('Muslos de pollo', 'g', 'Carne');
  I('Carne picada', 'g', 'Carne');
  I('Merluza', 'g', 'Pescado y marisco');
  I('Masa de pizza', 'ud', 'Refrigerados');
  I('Huevos', 'ud', 'Lácteos y huevos');
  I('Quesitos', 'ud', 'Lácteos y huevos');
  I('Lentejas', 'g', 'Despensa');
  I('Macarrones', 'g', 'Despensa');
  I('Arroz', 'g', 'Despensa');
  I('Tomate frito', 'g', 'Despensa');
  I('Espárragos trigueros', 'g', 'Fruta y verdura');
  I('Pechuga de pollo', 'g', 'Carne');

  const P = (nombre, items, tipo = 'segundo') => {
    const p = { id: uuid(), nombre, raciones: 4, tipo };
    d.platos.push(p);
    for (const [n, c] of items) d.plato_ingredientes.push({ plato_id: p.id, ingrediente_id: ing[n].id, cantidad: c });
  };
  P('Lentejas con chorizo', [['Lentejas', 400], ['Chorizo', 150], ['Patata', 300], ['Zanahoria', 2], ['Cebolla', 1], ['Pimiento verde', 1]], 'primero');
  P('Tortilla de patatas', [['Huevos', 6], ['Patata', 800], ['Cebolla', 1]]);
  P('Pollo al horno con patatas', [['Muslos de pollo', 1000], ['Patata', 600], ['Cebolla', 1], ['Limón', 1]]);
  P('Macarrones con tomate y carne', [['Macarrones', 400], ['Tomate frito', 400], ['Carne picada', 300], ['Queso rallado', 100]], 'primero');
  P('Merluza a la plancha con ensalada', [['Merluza', 600], ['Lechuga', 1], ['Tomate', 3]]);
  P('Crema de calabacín', [['Calabacín', 3], ['Patata', 300], ['Cebolla', 1], ['Quesitos', 4]], 'primero');
  P('Pizza casera', [['Masa de pizza', 2], ['Tomate frito', 200], ['Mozzarella', 250], ['Jamón cocido', 150]]);
  P('Pechugas a la plancha', [['Pechuga de pollo', 600]]);
  P('Espárragos trigueros a la plancha', [['Espárragos trigueros', 500]], 'guarnicion');
  P('Calabacín a la plancha', [['Calabacín', 2]], 'guarnicion');
  P('Ensalada', [['Lechuga', 1], ['Tomate', 2]], 'guarnicion');
  P('Arroz a la cubana', [['Arroz', 300], ['Tomate frito', 400], ['Huevos', 4], ['Plátano', 4]]);
  return d;
}
