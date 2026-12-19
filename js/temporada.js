// Productos de temporada (meses aproximados en el norte de la península / Euskadi).
// Un plato es "de temporada" si todos sus productos con temporada conocida lo están este mes.
// Lo que se encuentra todo el año (cebolla, patata, zanahoria, lechuga…) no cuenta.
// [palabras clave, meses (1 = enero)]
const rango = (a, b) => { const m = []; for (let i = a; ; i = i % 12 + 1) { m.push(i); if (i === b) break; } return m; };
const TABLA = [
  // Verdura y hortaliza
  [['calabacin'], rango(6, 9)],
  [['berenjena'], rango(7, 10)],
  [['tomate'], rango(6, 9)],
  [['pimiento'], rango(7, 10)],
  [['pepino'], rango(6, 9)],
  [['judias verdes', 'judia verde', 'vainas'], rango(6, 9)],
  [['puerro'], rango(10, 4)],
  [['calabaza'], rango(9, 1)],
  [['batata', 'boniato'], rango(10, 1)],
  [['coliflor', 'brocoli', 'repollo', 'berza', 'lombarda', 'col '], rango(10, 3)],
  [['acelga', 'espinaca'], rango(10, 4)],
  [['alcachofa'], rango(11, 4)],
  [['cardo'], rango(11, 2)],
  [['esparrago'], rango(3, 6)],
  [['guisante', 'haba'], rango(3, 6)],
  [['seta', 'hongo', 'boletus'], rango(9, 11)],
  [['apio', 'nabo', 'remolacha'], rango(10, 3)],
  [['endivia'], rango(11, 3)],
  [['maiz'], rango(8, 10)],
  // Fruta
  [['fresa'], rango(3, 6)],
  [['cereza'], rango(5, 7)],
  [['melocoton', 'nectarina', 'albaricoque', 'ciruela'], rango(6, 9)],
  [['sandia', 'melon'], rango(6, 9)],
  [['uva'], rango(8, 10)],
  [['higo'], rango(8, 9)],
  [['manzana'], rango(9, 2)],
  [['pera'], rango(8, 12)],
  [['naranja', 'mandarina', 'pomelo'], rango(11, 4)],
  [['kiwi'], rango(11, 4)],
  [['caqui'], rango(10, 12)],
  // Pescado
  [['bonito'], rango(6, 9)],
  [['sardina'], rango(5, 9)],
  [['anchoa', 'bocarte'], rango(4, 6)],
  [['chicharro', 'verdel', 'txitxarro'], rango(3, 9)],
];
// Productos en conserva o congelados: se ignoran
const IGNORAR = ['frito', 'triturado', 'concentrado', 'congelad', 'bote', 'lata', 'conserva', 'pimienta', 'pimenton', 'choricero', 'piquillo'];

const norm = s => String(s).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
const tiene = (n, claves) => claves.some(c => new RegExp(`(^|[^a-z])${c}`).test(n));

export function mesesDe(nombre) {
  const n = norm(nombre);
  if (IGNORAR.some(x => n.includes(x))) return null;
  for (const [claves, meses] of TABLA) if (tiene(n, claves)) return meses;
  return null;
}

// Devuelve { estado: 'si' | 'no' | null, fuera: [nombres fuera de temporada] }
export function temporadaDe(plato, data, mes = new Date().getMonth() + 1) {
  const fuera = [];
  let conocidos = 0;
  for (const pi of data.plato_ingredientes) {
    if (pi.plato_id !== plato.id) continue;
    const ing = data.ingredientes.find(i => i.id === pi.ingrediente_id);
    const meses = ing && mesesDe(ing.nombre);
    if (!meses) continue;
    conocidos++;
    if (!meses.includes(mes)) fuera.push(ing.nombre);
  }
  // Ajuste manual del plato
  if (plato.temporada === 'si') return { estado: 'si', fuera };
  if (plato.temporada === 'no') return { estado: 'no', fuera };
  if (!conocidos) return { estado: null, fuera };
  return { estado: fuera.length ? 'no' : 'si', fuera };
}
export const deTemporada = (plato, data) => temporadaDe(plato, data).estado === 'si';
