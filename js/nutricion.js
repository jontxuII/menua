// Estimación aproximada de hidratos, proteínas y verdura a partir de los ingredientes.
// Es orientativa: se reconoce cada ingrediente por su nombre y se usan valores medios.

const norm = s => String(s).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
// Coincidencia al principio de palabra ("pan" sí, "panceta" no)
const tiene = (n, claves) => claves.some(c => new RegExp(`(^|[^a-z])${c}`).test(n));

// [palabras clave, hidratos g/100 g, proteína g/100 g, peso de 1 unidad en g]
// El orden importa: gana la primera fila que coincide.
const TABLA = [
  [['pasta de curry', 'pasta de sesamo'], 0, 0, 0],
  [['atun en lata'], 0, 25, 80],
  [['garbanzos cocidos', 'alubias cocidas', 'lentejas cocidas'], 15, 7, 0],
  [['patatas fritas'], 30, 3, 0],
  [['arroz'], 78, 7, 0],
  [['macarron', 'espagueti', 'spaghetti', 'fideo', 'tallarin', 'pasta', 'lasana', 'placas de lasana', 'canelon', 'tortellini', 'ravioli', 'noodle'], 72, 12, 25],
  [['cuscus', 'cous cous', 'bulgur'], 72, 12, 0],
  [['quinoa'], 64, 14, 0],
  [['harina', 'maicena', 'pan rallado', 'rebozado'], 76, 8, 0],
  [['masa de pizza', 'masa pizza', 'masa quebrada', 'masa de hojaldre', 'hojaldre'], 45, 7, 250],
  [['tortilla de trigo', 'tortillas de trigo', 'wrap', 'fajita'], 50, 8, 40],
  [['pan'], 50, 9, 250],
  [['lenteja', 'garbanzo', 'alubia', 'judia blanca', 'judias blancas', 'frijol', 'pocha'], 50, 22, 0],
  [['patata', 'papa'], 17, 2, 150],
  [['batata', 'boniato'], 20, 2, 200],
  [['platano'], 23, 1, 120],
  [['maiz'], 19, 3, 0],
  [['azucar', 'miel'], 100, 0, 0],
  [['galleta'], 70, 7, 10],
  // Proteínas
  [['huevo'], 1, 13, 60],
  [['pechuga', 'pollo', 'pavo', 'conejo', 'alitas', 'muslo'], 0, 21, 1200],
  [['ternera', 'carne', 'cerdo', 'lomo', 'solomillo', 'costilla', 'chuleta', 'cordero', 'hamburguesa', 'albondiga'], 0, 19, 400],
  [['salchicha'], 2, 13, 50],
  [['merluza', 'bacalao', 'salmon', 'lubina', 'dorada', 'sardina', 'bonito', 'rape', 'lenguado', 'atun', 'pescado'], 0, 19, 350],
  [['gamba', 'langostino', 'mejillon', 'almeja', 'calamar', 'sepia', 'marisco', 'gula'], 1, 15, 0],
  [['chorizo', 'jamon', 'bacon', 'panceta', 'morcilla'], 1, 24, 150],
  [['queso', 'mozzarella', 'parmesano', 'quesito'], 2, 22, 17],
  [['tofu'], 2, 12, 0],
  [['yogur'], 5, 4, 125],
  [['leche'], 5, 3, 0],
];

// Verduras y hortalizas (peso aproximado de 1 unidad en g)
const VERDURAS = [
  [['lechuga', 'coliflor', 'brocoli', 'calabaza', 'repollo'], 400],
  [['calabacin', 'berenjena', 'pepino'], 250],
  [['cebolla', 'pimiento', 'puerro', 'alcachofa', 'endivia', 'tomate', 'nabo', 'remolacha'], 130],
  [['zanahoria', 'cebolleta', 'apio'], 80],
  [['acelga', 'espinaca', 'judias verdes', 'judia verde', 'esparrago', 'champinon', 'seta', 'guisante', 'rucula', 'menestra', 'canonigo', 'verdura'], 100],
];
// No cuentan como verdura aunque lo parezcan
const NO_VERDURA = ['tomate frito', 'tomate concentrado', 'pastilla', 'caldo'];

function infoIngrediente(ing) {
  const n = norm(ing.nombre);
  let hc = 0, prot = 0, pesoUd = 100, verdura = false, encontrado = false;
  for (const [claves, h, p, peso] of TABLA) {
    if (tiene(n, claves)) { hc = h; prot = p; if (peso) pesoUd = peso; encontrado = true; break; }
  }
  if (!NO_VERDURA.some(x => n.includes(x))) {
    for (const [claves, peso] of VERDURAS) {
      if (tiene(n, claves)) { verdura = true; if (!encontrado) pesoUd = peso; break; }
    }
  }
  return { hc, prot, verdura, pesoUd };
}

// Gramos por persona de hidratos, proteína y verdura de un plato
export function nutrientesPorPersona(plato, data) {
  const r = { hc: 0, proteina: 0, verdura: 0 };
  // Si el plato tiene categoría (alimentos simples) y no se reconoce el ingrediente, se usan valores medios
  const RESPALDO = { proteina: { hc: 0, prot: 20 }, hc: { hc: 25, prot: 3 }, verdura: { hc: 0, prot: 0, verdura: true } };
  for (const pi of data.plato_ingredientes) {
    if (pi.plato_id !== plato.id) continue;
    const ing = data.ingredientes.find(i => i.id === pi.ingrediente_id);
    if (!ing || ing.unidad === 'gusto') continue;
    let info = infoIngrediente(ing);
    if (plato.categoria && !info.hc && !info.prot && !info.verdura) info = { ...info, verdura: false, ...RESPALDO[plato.categoria] };
    // Cucharada ≈ 15 g, cucharadita ≈ 5 g
    const gramos = ing.unidad === 'ud' ? pi.cantidad * info.pesoUd : ing.unidad === 'cda' ? pi.cantidad * 15 : ing.unidad === 'cdta' ? pi.cantidad * 5 : pi.cantidad;
    r.hc += gramos * info.hc / 100;
    r.proteina += gramos * info.prot / 100;
    if (info.verdura) r.verdura += gramos;
  }
  const n = plato.raciones || 1;
  return { hc: r.hc / n, proteina: r.proteina / n, verdura: r.verdura / n };
}

export const hidratosPorPersona = (plato, data) => nutrientesPorPersona(plato, data).hc;

// A partir de unos 40 g de hidratos por persona consideramos el plato "alto en hidratos"
export const UMBRAL_HIDRATOS = 40;
export const altoEnHidratos = (plato, data) => hidratosPorPersona(plato, data) >= UMBRAL_HIDRATOS;

// Mínimos orientativos por persona para la comida + la cena de un día
export const MINIMOS_DIA = { hc: 50, verdura: 200, proteina: 40 };
