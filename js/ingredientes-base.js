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
  ['Pan rallado', 'g', D], ['Tomate frito', 'g', D], ['Tomate triturado', 'g', D], ['Tomate concentrado', 'g', D], ['Tomate concentrado (bote)', 'ud', D], ['Pimiento choricero', 'ud', D], ['Pimiento choricero (bote)', 'g', D],
  ['Atún en lata', 'ud', D], ['Caldo de pollo', 'ml', D], ['Caldo de verduras', 'ml', D], ['Caldo de pescado', 'ml', D],
  ['Pastilla de caldo de pollo', 'ud', D], ['Salsa de soja', 'ml', D], ['Vinagre', 'ml', D], ['Vino blanco', 'ml', D],
  ['Leche de coco', 'ml', D], ['Azúcar', 'g', D], ['Azúcar moreno', 'g', D], ['Miel', 'g', D], ['Aceitunas', 'g', D],
  ['Guindillas en vinagre', 'ud', D], ['Pimientos del piquillo', 'g', D], ['Maíz dulce', 'g', D], ['Champiñones laminados (bote)', 'g', D],
  ['Tortillas de trigo', 'ud', D], ['Frutos secos', 'g', D], ['Pasas', 'g', D], ['Levadura', 'g', D],
  ['Mayonesa', 'g', D], ['Ketchup', 'g', D], ['Mostaza', 'g', D], ['Curry', 'gusto', D], ['Pimentón', 'gusto', D],
  // Especias y condimentos (al gusto: no salen en la lista de la compra)
  ['Sal', 'gusto', D], ['Pimienta negra', 'gusto', D], ['Pimienta blanca', 'gusto', D], ['Tomillo', 'gusto', D], ['Orégano', 'gusto', D],
  ['Cúrcuma', 'gusto', D], ['Comino', 'gusto', D], ['Canela', 'gusto', D], ['Laurel', 'gusto', D], ['Romero', 'gusto', D],
  ['Nuez moscada', 'gusto', D], ['Pimentón picante', 'gusto', D], ['Pimentón de la Vera', 'gusto', D], ['Perejil seco', 'gusto', D],
  ['Ajo en polvo', 'gusto', D], ['Cebolla en polvo', 'gusto', D], ['Jengibre en polvo', 'gusto', D], ['Guindilla', 'gusto', D],
  ['Cayena', 'gusto', D], ['Hierbas provenzales', 'gusto', D], ['Eneldo', 'gusto', D], ['Estragón', 'gusto', D], ['Clavo', 'gusto', D], ['Azafrán', 'gusto', D],
  ['Aceite de oliva', 'gusto', D], ['Aceite de girasol', 'gusto', D],
  // Congelados
  ['Guisantes congelados', 'g', Z], ['Menestra congelada', 'g', Z], ['Espinacas congeladas', 'g', Z],
  ['Gambas congeladas', 'g', Z], ['Calamares congelados', 'g', Z], ['Patatas fritas congeladas', 'g', Z],
  // Panadería
  ['Pan', 'ud', PA], ['Pan de molde', 'ud', PA], ['Pan de hamburguesa', 'ud', PA], ['Pan de perrito', 'ud', PA],
  // Bebidas
  ['Cerveza', 'ml', B],
];

// Nombre en euskera de cada ingrediente predefinido (y de otros habituales).
// Se usa para traducir automáticamente los ingredientes que aún no tienen nombre en euskera.
// Se puede corregir cada nombre a mano desde Platerak › Osagaiak.
export const NOMBRES_EU = {
  // Fruta y verdura
  'Acelgas': 'Zerbak', 'Aguacate': 'Ahuakatea', 'Ajo': 'Baratxuria', 'Ajo (dientes)': 'Baratxuri-atalak', 'Alcachofa': 'Orburua',
  'Apio': 'Apioa', 'Batata': 'Batata', 'Berenjena': 'Berenjena', 'Brócoli': 'Brokolia', 'Calabacín': 'Kalabazina',
  'Calabaza': 'Kalabaza', 'Cebolla': 'Tipula', 'Cebolleta': 'Tipulina', 'Champiñones': 'Txanpinoiak', 'Coliflor': 'Azalorea',
  'Endivia': 'Endibia', 'Espárragos trigueros': 'Zainzuri berdeak', 'Espinacas': 'Espinakak', 'Guisantes': 'Ilarrak',
  'Jengibre': 'Jengibrea', 'Judías verdes': 'Babarrun berdeak', 'Lechuga': 'Letxuga', 'Limón': 'Limoia', 'Manzana': 'Sagarra',
  'Naranja': 'Laranja', 'Patata': 'Patata', 'Patatas': 'Patatak', 'Pepino': 'Pepinoa', 'Perejil': 'Perrexila', 'Pimiento rojo': 'Piper gorria',
  'Pimiento verde': 'Piper berdea', 'Pimiento': 'Piperra', 'Plátano': 'Platanoa', 'Puerro': 'Porrua', 'Puerros': 'Porruak', 'Rúcula': 'Errukula', 'Setas': 'Perretxikoak',
  'Tomate': 'Tomatea', 'Tomates': 'Tomateak', 'Tomates cherry': 'Gerezi-tomateak', 'Zanahoria': 'Azenarioa', 'Zanahorias': 'Azenarioak',
  'Albahaca': 'Albaka', 'Cilantro': 'Martorria',
  'Fresas': 'Marrubiak', 'Pera': 'Udarea', 'Kiwi': 'Kiwia', 'Uvas': 'Mahatsak', 'Melón': 'Meloia', 'Sandía': 'Angurria',
  'Nabo': 'Arbia', 'Nabos': 'Arbiak', 'Remolacha': 'Erremolatxa', 'Lima': 'Lima', 'Cebollas': 'Tipulak', 'Ajos': 'Baratxuriak',
  'Diente de ajo': 'Baratxuri-atala', 'Dientes de ajo': 'Baratxuri-atalak', 'Laurel': 'Ereinotza', 'Romero': 'Erromeroa', 'Tomillo': 'Ezkaia',
  'Orégano': 'Oreganoa', 'Puerro (blanco)': 'Porrua (zuria)',
  // Carne
  'Pechuga de pollo': 'Oilasko-bularkia', 'Muslos de pollo': 'Oilasko-izterrak', 'Pollo entero': 'Oilasko osoa', 'Pollo': 'Oilaskoa',
  'Alitas de pollo': 'Oilasko-hegalak', 'Carne picada': 'Haragi xehatua', 'Carne picada de ternera': 'Txahal-haragi xehatua',
  'Filetes de ternera': 'Txahal-xerrak', 'Carne para guisar': 'Gisatzeko haragia', 'Lomo de cerdo': 'Txerri-solomoa',
  'Solomillo de cerdo': 'Txerri-azpizuna', 'Costillas de cerdo': 'Txerri-saiheskiak', 'Costilla de cerdo': 'Txerri-saihets',
  'Chuletas de cerdo': 'Txerri-txuletak', 'Chuletas de cordero': 'Arkume-txuletak', 'Pavo (filetes)': 'Indioilarra (xerrak)',
  'Hamburguesas': 'Hanburgesak', 'Salchichas': 'Saltxitxak', 'Albóndigas': 'Haragi-bolak', 'Conejo': 'Untxia', 'Cerdo': 'Txerria',
  'Ternera': 'Txahala',
  // Pescado y marisco
  'Merluza': 'Legatza', 'Bacalao': 'Bakailaoa', 'Salmón': 'Izokina', 'Lubina': 'Lupia', 'Dorada': 'Urraburua',
  'Sardinas': 'Sardinak', 'Bonito': 'Hegaluzea', 'Gambas': 'Ganbak', 'Langostinos': 'Otarrainxkak', 'Mejillones': 'Muskuiluak',
  'Almejas': 'Txirlak', 'Calamares': 'Txipiroiak', 'Sepia': 'Txokoa', 'Rape': 'Zapoa', 'Lenguado': 'Mihi-arraina',
  // Charcutería y quesos
  'Chorizo': 'Txorizoa', 'Jamón serrano': 'Urdaiazpiko ondua', 'Jamón cocido': 'Urdaiazpiko egosia', 'Bacon': 'Bacona',
  'Panceta': 'Hirugiharra', 'Morcilla': 'Odolkia', 'Queso rallado': 'Gazta birrindua', 'Queso fresco': 'Gazta freskoa',
  'Queso curado': 'Gazta ondua', 'Mozzarella': 'Mozzarella', 'Queso en lonchas': 'Gazta xerratan',
  'Pavo en lonchas': 'Indioilarra xerratan', 'Queso parmesano': 'Parmesano gazta', 'Queso pecorino': 'Pecorino gazta',
  'Queso Idiazabal': 'Idiazabal gazta', 'Queso': 'Gazta', 'Guanciale': 'Guanciale',
  // Lácteos y huevos
  'Huevos': 'Arrautzak', 'Huevo': 'Arrautza', 'Yemas de huevo': 'Arrautza-gorringoak', 'Leche': 'Esnea',
  'Leche de almendras': 'Almendra-esnea', 'Leche de avena': 'Oloa-esnea', 'Nata para cocinar': 'Sukaldatzeko esnegaina',
  'Nata': 'Esnegaina', 'Mantequilla': 'Gurina', 'Yogur natural': 'Jogurt naturala', 'Quesitos': 'Gaztatxoak', 'Queso crema': 'Krema-gazta',
  // Refrigerados
  'Masa de pizza': 'Pizza-orea', 'Masa de hojaldre': 'Hostore-orea', 'Masa quebrada': 'Ore hautsia', 'Tofu': 'Tofua',
  'Gulas': 'Gulak', 'Hummus': 'Hummusa', 'Gazpacho': 'Gazpatxoa',
  // Despensa
  'Arroz': 'Arroza', 'Arroz redondo': 'Arroz biribila', 'Arroz basmati': 'Basmati arroza', 'Macarrones': 'Makarroiak',
  'Espaguetis': 'Espagetiak', 'Fideos': 'Fideoak', 'Tallarines': 'Tallarinak', 'Placas de lasaña': 'Lasaina-xaflak',
  'Cuscús': 'Kuskusa', 'Quinoa': 'Kinoa', 'Lentejas': 'Dilistak', 'Garbanzos': 'Txitxirioak',
  'Garbanzos cocidos (bote)': 'Txitxirio egosiak (potoa)', 'Alubias blancas': 'Babarrun zuriak', 'Alubias rojas': 'Babarrun gorriak',
  'Alubias cocidas (bote)': 'Babarrun egosiak (potoa)', 'Harina': 'Irina', 'Maicena': 'Arto-irina', 'Pan rallado': 'Ogi birrindua',
  'Tomate frito': 'Tomate frijitua', 'Tomate triturado': 'Tomate birrindua', 'Tomate concentrado': 'Tomate kontzentratua', 'Tomate concentrado (bote)': 'Tomate kontzentratua (potoa)', 'Pimiento choricero': 'Piper txorizeroa', 'Pimiento choricero (bote)': 'Piper txorizero-mamia (potoa)', 'Pimientos de piquillo': 'Piquillo piperrak',
  'Atún en lata': 'Atuna latan', 'Atún': 'Atuna', 'Caldo de pollo': 'Oilasko-salda', 'Caldo de verduras': 'Barazki-salda',
  'Caldo de pescado': 'Arrain-salda', 'Caldo': 'Salda', 'Pastilla de caldo de pollo': 'Oilasko-salda pastilla',
  'Salsa de soja': 'Soja-saltsa', 'Vinagre': 'Ozpina', 'Vino blanco': 'Ardo zuria', 'Vino tinto': 'Ardo beltza',
  'Leche de coco': 'Koko-esnea', 'Azúcar': 'Azukrea', 'Azúcar moreno': 'Azukre beltzarana', 'Miel': 'Eztia', 'Aceitunas': 'Olibak',
  'Guindillas en vinagre': 'Piperminak ozpinetan', 'Pimientos del piquillo': 'Piquillo piperrak', 'Maíz dulce': 'Arto gozoa',
  'Champiñones laminados (bote)': 'Txanpinoi xerratuak (potoa)', 'Tortillas de trigo': 'Gari-tortillak', 'Frutos secos': 'Fruitu lehorrak',
  'Pasas': 'Mahaspasak', 'Levadura': 'Legamia', 'Mayonesa': 'Maionesa', 'Ketchup': 'Ketchupa', 'Mostaza': 'Ziapea',
  'Curry': 'Curry-a', 'Pimentón': 'Piperrautsa', 'Semillas de sésamo': 'Sesamo-haziak', 'Sésamo': 'Sesamoa',
  'Aceite de oliva': 'Oliba-olioa', 'Aceite': 'Olioa', 'Sal': 'Gatza', 'Pimienta': 'Piperbeltza', 'Pimienta negra': 'Piperbeltza', 'Pimienta blanca': 'Piper zuria', 'Cúrcuma': 'Kurkuma', 'Nuez moscada': 'Muskatu-intxaurra', 'Pimentón picante': 'Piperrauts mina', 'Pimentón de la Vera': 'La Verako piperrautsa', 'Perejil seco': 'Perrexil lehorra', 'Ajo en polvo': 'Baratxuri-hautsa', 'Cebolla en polvo': 'Tipula-hautsa', 'Jengibre en polvo': 'Jengibre-hautsa', 'Guindilla': 'Piperbizia', 'Cayena': 'Kaiena', 'Hierbas provenzales': 'Proventzako belarrak', 'Eneldo': 'Aneta', 'Estragón': 'Estragoia', 'Clavo': 'Iltzea', 'Azafrán': 'Azafraia', 'Aceite de girasol': 'Ekilore-olioa',
  'Agua': 'Ura', 'Comino': 'Kumino', 'Canela': 'Kanela',
  // Congelados
  'Guisantes congelados': 'Ilar izoztuak', 'Menestra congelada': 'Barazki-nahaste izoztua', 'Espinacas congeladas': 'Espinaka izoztuak',
  'Gambas congeladas': 'Ganba izoztuak', 'Calamares congelados': 'Txipiroi izoztuak', 'Patatas fritas congeladas': 'Patata frijitu izoztuak',
  // Panadería
  'Pan': 'Ogia', 'Pan de molde': 'Moldeko ogia', 'Pan de hamburguesa': 'Hanburgesa-ogia', 'Pan de perrito': 'Txakurtxo-ogia',
  // Bebidas
  'Cerveza': 'Garagardoa',
};
