// Dibujo de cada plato para el tema «Mesa puesta» (img/platos/*.svg).
// Se elige por palabras del nombre; si ninguna encaja, por los ingredientes; y si no, por el tipo.
// Para dar dibujo a un plato nuevo, añade su palabra a la línea que toque (en euskera, castellano o los dos).
// Gana la primera línea que encaja, así que lo más concreto va antes.
const REGLAS = [
  ['tortitas', 'tortita|pancake|crepe|creps'],
  ['galletas', 'galleta|cookie|gaileta'],
  ['magdalenas', 'magdalena|muffin|cupcake'],
  ['bizcocho', 'bizcocho|bizkotxo|brownie|coulant'],
  ['tarta', 'tarta|pastel|cheesecake|pastela'],
  ['flan', 'flan|natillas|cuajada|mamia|pudin|arroz con leche|arroz-esne'],
  ['helado', 'helado|izozki|sorbete'],
  ['yogur', 'yogur|jogurt'],
  ['pizza', 'pizza'],
  ['hamburguesa', 'hamburgues|burger'],
  ['bocadillo', 'bocadillo|bocata|sandwich|ogitarteko|otarteko|tostada|perrito|wrap|burrito|fajita|taco|kebab'],
  ['empanada', 'empanada|empanadilla|quiche|hojaldre|enpanada'],
  ['lasana', 'lasana|canelon|kaneloi|moussaka|musaka'],
  ['carbonara', 'carbonara|espagueti|spaghetti|espageti|tallarin|noodle|fideo|yakisoba|fettuc|linguin|ramen'],
  ['macarrones', 'macarron|makarroi|pasta|raviol|tortellini|gnocchi|noqui|penne|rigaton'],
  ['salmorejo', 'salmorejo|gazpacho|gazpatxo|crema de tomate|sopa de tomate'],
  ['sopa', 'almeja|txirla|marmitako|sopa|zopa|caldo|salda|consome'],
  ['crema-naranja', '(crema|pure|krema) .*(calabaza|zanahoria|kalabaza|azenario|marisco)|(calabaza|kalabaza|azenario).*(krema|purea)'],
  ['crema', 'crema|krema|pure|vichyssoise|porrusalda'],
  ['lentejas', 'lenteja|dilista'],
  ['garbanzos', 'garbanzo|txitxirio|cocido|potaje|humus|hummus'],
  ['alubias', 'alubia|babarrun|judias rojas|fabada|frijol|indaba|chili'],
  ['berenjena', 'berenjena|alberjini|calabacin(es)? relleno|pimientos? relleno'],
  ['tofu', 'tofu|tempeh|seitan|heura'],
  ['tortilla', 'tortilla|patata-tortila'],
  ['huevos', 'huevo|arrautza|revuelto|nahaski'],
  ['croquetas', 'croqueta|kroketa|nugget|san jacobo|cachopo|varita|rebozad'],
  ['albondigas', 'albondiga|almondiga|haragi-bola'],
  ['costilla', 'costilla|saiheski|txuleta|chuleta'],
  ['agridulce', 'agridulce|gozo-?garratz|curry|wok|salteado|fajitas'],
  ['salmon', 'salmon|izokin|trucha|amuarrain|atun|bonito|hegaluze'],
  ['gambas', 'gamba|langostino|otarrainxka|sepia|calamar|txipiroi|chipiron|txibia|pulpo|olagarro|mejillon|muskuilu'],
  ['merluza', 'merluza|lebatz|bacalao|bakailao|pescado|arrain|lubina|dorada|urraburu|rape|lenguado|gallo|sardina|anchoa|antxoa|boqueron|verdel|txitxarro|rodaballo|panga'],
  ['arroz-blanco', 'arroz blanco|arroz cocido|arroz basmati|arroz integral|arroz zuri'],
  ['arroz', 'arroz|paella|risotto|cuscus|kuskus|quinoa|couscous'],
  ['pollo', 'pollo|oilasko|pechuga|pavo|indioilar|muslo|alitas|conejo|untxi|codorniz'],
  ['trigueros', 'triguero|esparrago|zainzuri|judias verdes|vainas|leka'],
  ['patatas', 'patatas? (frita|asada|panadera|cocida|al horno|gajo|brava)|patata (frijitu|erre)|pure de patata'],
  ['riojana', 'riojana|patatas|patatak|patata|guiso'],
  ['ensalada', 'ensalada|entsalada|lechuga|letxuga|tomate|rucula|canonigos'],
  ['verduras', 'verdura|barazki|menestra|brocoli|brokoli|coliflor|azalore|calabacin|kalabazin|espinaca|espinaka|acelga|zerba|alcachofa|orburu|champi|seta|perretxiko|onddo|pimiento|piper|guisante|ilar|zanahoria|pisto|parrillada'],
  ['filete', 'filete|ternera|txahal|lomo|solomo|solomillo|entrecot|carne|haragi|cerdo|txerri|cordero|arkume|carrillera|masaila|redondo|bistec|jamon|chorizo|txorizo|salchicha|saltxitxa|txistorra'],
  ['fruta', 'fruta|manzana|sagar|platano|platano|naranja|laranja|fresa|marrubi|pera|melon|sandia|kiwi|uva|macedonia|pina|melocoton'],
].map(([d, r]) => [d, new RegExp(`(^|[^a-z])(${r})`)]);
const POR_TIPO = { primero: 'generico-primero', segundo: 'filete', guarnicion: 'verduras', postre: 'fruta' };
export const DIBUJOS = [...new Set([...REGLAS.map(([d]) => d), 'generico-primero'])];

const limpio = s => String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
const buscar = texto => REGLAS.find(([, r]) => r.test(texto))?.[0];

// ingredientes: nombres en castellano, del que más cantidad lleva al que menos
export function dibujoDe(plato, ingredientes = []) {
  const porNombre = buscar(limpio(plato.nombre));
  if (porNombre) return porNombre;
  if (plato.tipo !== 'postre') for (const i of ingredientes) {
    const d = buscar(limpio(i));
    if (d && !['crema', 'sopa'].includes(d)) return d;
  }
  return POR_TIPO[plato.tipo] || 'generico-primero';
}
