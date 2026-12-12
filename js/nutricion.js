// Estimación aproximada de hidratos de carbono a partir de los ingredientes.
// Solo cuenta los ingredientes ricos en hidratos (por nombre); el resto se ignora.
// [palabras clave, gramos de hidratos por 100 g, peso aproximado de 1 unidad en g]
const TABLA = [
  [['arroz'], 78, 0],
  [['macarron', 'espagueti', 'spaghetti', 'fideo', 'tallarin', 'pasta', 'lasana', 'canelon', 'tortellini', 'ravioli', 'noodle'], 72, 0],
  [['cuscus', 'cous cous', 'bulgur'], 72, 0],
  [['quinoa'], 64, 0],
  [['harina', 'maicena', 'pan rallado', 'rebozado'], 76, 0],
  [['masa de pizza', 'masa pizza', 'masa quebrada', 'hojaldre'], 45, 250],
  [['tortilla de trigo', 'tortillas de trigo', 'wrap', 'fajita'], 50, 40],
  [['pan'], 50, 250],
  [['lenteja', 'garbanzo', 'alubia', 'judia blanca', 'judias blancas', 'frijol', 'pocha'], 50, 0],
  [['patata', 'papa'], 17, 150],
  [['batata', 'boniato'], 20, 200],
  [['platano'], 23, 120],
  [['maiz'], 19, 0],
  [['azucar', 'miel'], 100, 0],
  [['galleta'], 70, 10],
];
const EXCLUIR = ['panceta', 'panela', 'papaya', 'pasta de curry', 'pasta de sesamo'];
const norm = s => String(s).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');

function porIngrediente(ing) {
  const n = norm(ing.nombre);
  // Legumbres ya cocidas (de bote) tienen bastantes menos hidratos
  const cocido = /cocid|bote|conserva/.test(n);
  for (const [claves, hc, pesoUd] of TABLA) {
    // Coincidencia al principio de palabra ("pan" sí, "panceta" no: ver EXCLUIR)
    if (claves.some(c => new RegExp(`(^|[^a-z])${c}`).test(n)) && !EXCLUIR.some(e => n.includes(e))) return { hc: cocido && hc === 50 ? 15 : hc, pesoUd };
  }
  return null;
}

// Gramos de hidratos por persona de un plato
export function hidratosPorPersona(plato, data) {
  let total = 0;
  for (const pi of data.plato_ingredientes) {
    if (pi.plato_id !== plato.id) continue;
    const ing = data.ingredientes.find(i => i.id === pi.ingrediente_id);
    const info = ing && porIngrediente(ing);
    if (!info) continue;
    const gramos = ing.unidad === 'ud' ? pi.cantidad * (info.pesoUd || 100) : pi.cantidad;
    total += gramos * info.hc / 100;
  }
  return total / (plato.raciones || 1);
}

// A partir de unos 40 g de hidratos por persona consideramos el plato "alto en hidratos"
export const UMBRAL_HIDRATOS = 40;
export const altoEnHidratos = (plato, data) => hidratosPorPersona(plato, data) >= UMBRAL_HIDRATOS;
