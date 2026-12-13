// Ingredientes predefinidos que se sugieren al escribir en un plato.
// [nombre, unidad, sección]. Al elegir uno se rellenan solos la unidad y la sección.
// Si la casa ya tiene ese ingrediente, se usa el suyo.
const F = 'Fruta y verdura', C = 'Carne', P = 'Pescado y marisco', Q = 'Charcutería y quesos',
  L = 'Lácteos y huevos', D = 'Despensa', R = 'Refrigerados', Z = 'Congelados', PA = 'Panadería', B = 'Bebidas';

export const INGREDIENTES_BASE = [
  // Fruta y verdura
  ['Acelgas', 'g', F], ['Aguacate', 'ud', F], ['Ajo', 'ud', F], ['Ajo (dientes)', 'ud', F], ['Alcachofa', 'ud', F],
  ['Apio', 'ud', F], ['Batata', 'ud', F], ['Berenjena', 'ud', F], ['Brócoli', 'g', F], ['Calabacín', 'ud', F],
  ['Calabaza', 'g', F], ['Cebolla', 'ud', F], ['Cebolleta', 'ud', F], ['Champiñones', 'g', F], ['Coliflor', 'g', F],
  ['Endivia', 'ud', F], ['Espárragos trigueros', 'g', F], ['Espinacas', 'g', F], ['Guisantes', 'g', F],
  ['Jengibre', 'g', F], ['Judías verdes', 'g', F], ['Lechuga', 'ud', F], ['Limón', 'ud', F], ['Manzana', 'ud', F],
  ['Naranja', 'ud', F], ['Patata', 'g', F], ['Pepino', 'ud', F], ['Perejil', 'ud', F], ['Pimiento rojo', 'ud', F],
  ['Pimiento verde', 'ud', F], ['Plátano', 'ud', F], ['Puerro', 'ud', F], ['Rúcula', 'g', F], ['Setas', 'g', F],
  ['Tomate', 'ud', F], ['Tomates cherry', 'g', F], ['Zanahoria', 'ud', F], ['Albahaca', 'ud', F], ['Cilantro', 'ud', F],
  ['Fresas', 'g', F], ['Pera', 'ud', F], ['Kiwi', 'ud', F], ['Uvas', 'g', F], ['Melón', 'ud', F], ['Sandía', 'ud', F],
  ['Nabo', 'ud', F], ['Remolacha', 'ud', F], ['Lima', 'ud', F],
  // Carne
  ['Pechuga de pollo', 'g', C], ['Muslos de pollo', 'g', C], ['Pollo entero', 'ud', C], ['Alitas de pollo', 'g', C],
  ['Carne picada', 'g', C], ['Carne picada de ternera', 'g', C], ['Filetes de ternera', 'g', C], ['Carne para guisar', 'g', C],
  ['Lomo de cerdo', 'g', C], ['Solomillo de cerdo', 'ud', C], ['Costillas de cerdo', 'g', C], ['Chuletas de cerdo', 'g', C],
  ['Chuletas de cordero', 'g', C], ['Pavo (filetes)', 'g', C], ['Hamburguesas', 'ud', C], ['Salchichas', 'ud', C],
  ['Albóndigas', 'g', C], ['Conejo', 'g', C],
  // Pescado y marisco
  ['Merluza', 'g', P], ['Bacalao', 'g', P], ['Salmón', 'g', P], ['Lubina', 'ud', P], ['Dorada', 'ud', P],
  ['Sardinas', 'g', P], ['Bonito', 'g', P], ['Gambas', 'g', P], ['Langostinos', 'g', P], ['Mejillones', 'g', P],
  ['Almejas', 'g', P], ['Calamares', 'g', P], ['Sepia', 'g', P], ['Rape', 'g', P], ['Lenguado', 'g', P],
  // Charcutería y quesos
  ['Chorizo', 'g', Q], ['Jamón serrano', 'g', Q], ['Jamón cocido', 'g', Q], ['Bacon', 'g', Q], ['Panceta', 'g', Q],
  ['Morcilla', 'ud', Q], ['Queso rallado', 'g', Q], ['Queso fresco', 'g', Q], ['Queso curado', 'g', Q],
  ['Mozzarella', 'g', Q], ['Queso en lonchas', 'g', Q], ['Pavo en lonchas', 'g', Q], ['Queso parmesano', 'g', Q],
  // Lácteos y huevos
  ['Huevos', 'ud', L], ['Leche', 'ml', L], ['Leche de almendras', 'ml', L], ['Leche de avena', 'ml', L],
  ['Nata para cocinar', 'ml', L], ['Mantequilla', 'g', L], ['Yogur natural', 'ud', L], ['Quesitos', 'ud', L],
  ['Queso crema', 'g', L],
  // Refrigerados
  ['Masa de pizza', 'ud', R], ['Masa de hojaldre', 'ud', R], ['Masa quebrada', 'ud', R], ['Tofu', 'g', R],
  ['Gulas', 'g', R], ['Hummus', 'g', R], ['Gazpacho', 'ml', R],
  // Despensa
  ['Arroz', 'g', D], ['Arroz redondo', 'g', D], ['Arroz basmati', 'g', D], ['Macarrones', 'g', D], ['Espaguetis', 'g', D],
  ['Fideos', 'g', D], ['Tallarines', 'g', D], ['Placas de lasaña', 'ud', D], ['Cuscús', 'g', D], ['Quinoa', 'g', D],
  ['Lentejas', 'g', D], ['Garbanzos', 'g', D], ['Garbanzos cocidos (bote)', 'g', D], ['Alubias blancas', 'g', D],
  ['Alubias rojas', 'g', D], ['Alubias cocidas (bote)', 'g', D], ['Harina', 'g', D], ['Maicena', 'g', D],
  ['Pan rallado', 'g', D], ['Tomate frito', 'g', D], ['Tomate triturado', 'g', D], ['Tomate concentrado', 'g', D],
  ['Atún en lata', 'ud', D], ['Caldo de pollo', 'ml', D], ['Caldo de verduras', 'ml', D], ['Caldo de pescado', 'ml', D],
  ['Pastilla de caldo de pollo', 'ud', D], ['Salsa de soja', 'ml', D], ['Vinagre', 'ml', D], ['Vino blanco', 'ml', D],
  ['Leche de coco', 'ml', D], ['Azúcar', 'g', D], ['Azúcar moreno', 'g', D], ['Miel', 'g', D], ['Aceitunas', 'g', D],
  ['Guindillas en vinagre', 'ud', D], ['Pimientos del piquillo', 'g', D], ['Maíz dulce', 'g', D], ['Champiñones laminados (bote)', 'g', D],
  ['Tortillas de trigo', 'ud', D], ['Frutos secos', 'g', D], ['Pasas', 'g', D], ['Levadura', 'g', D],
  ['Mayonesa', 'g', D], ['Ketchup', 'g', D], ['Mostaza', 'g', D], ['Curry', 'g', D], ['Pimentón', 'g', D],
  // Congelados
  ['Guisantes congelados', 'g', Z], ['Menestra congelada', 'g', Z], ['Espinacas congeladas', 'g', Z],
  ['Gambas congeladas', 'g', Z], ['Calamares congelados', 'g', Z], ['Patatas fritas congeladas', 'g', Z],
  // Panadería
  ['Pan', 'ud', PA], ['Pan de molde', 'ud', PA], ['Pan de hamburguesa', 'ud', PA], ['Pan de perrito', 'ud', PA],
  // Bebidas
  ['Cerveza', 'ml', B],
];
