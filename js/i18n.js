// Textos de la app en euskera (eu) y castellano (es). Por defecto, euskera.
// Para añadir un texto: ponlo en los dos idiomas con la misma clave.

export const IDIOMAS = { eu: 'Euskara', es: 'Castellano' };

const TXT = {
  eu: {
    'tab.menu': 'Menua', 'tab.platos': 'Platerak', 'tab.lista': 'Zerrenda', 'tab.ajustes': 'Ezarpenak',
    dias: ['Astelehena', 'Asteartea', 'Asteazkena', 'Osteguna', 'Ostirala', 'Larunbata', 'Igandea'],
    meses: ['urt', 'ots', 'mar', 'api', 'mai', 'eka', 'uzt', 'abu', 'ira', 'urr', 'aza', 'abe'],
    comida: 'Bazkaria', cena: 'Afaria',
    'unidad.ud': 'ale',
    secciones: {
      'Fruta y verdura': 'Fruta eta barazkiak', 'Panadería': 'Okindegia',
      'Charcutería y quesos': 'Hestebeteak eta gaztak', 'Carne': 'Haragia',
      'Pescado y marisco': 'Arraina eta itsaskiak', 'Refrigerados': 'Hoztuak',
      'Lácteos y huevos': 'Esnekiak eta arrautzak', 'Despensa': 'Despentsa',
      'Congelados': 'Izoztuak', 'Bebidas': 'Edariak',
      'Droguería y limpieza': 'Garbiketa eta drogeria', 'Otros': 'Besteak',
    },

    semAnterior: 'Aurreko astea', semSiguiente: 'Hurrengo astea',
    verLista: '🛒 Ikusi erosketa-zerrenda',
    copiarSemana: 'Kopiatu aurreko asteko menua',
    vaciarSemana: 'Hustu aste hau',
    semanaAnteriorVacia: 'Aurreko astea hutsik dago',
    confirmSustituir: 'Aste honetako menua ordeztu egingo da. Jarraitu?',
    confirmVaciar: 'Aste honetako menua hustu?',

    buscar: 'Bilatu platera edo osagaia…',
    sinIngredientes: 'Osagairik gabe',
    noPlatos: 'Ez dago platerik',
    nuevoPlatoBtn: '＋ Plater berria',
    nuevoPlato: 'Plater berria', editarPlato: 'Editatu platera',
    nombre: 'Izena', nombreEj: 'Adib.: Dilistak txorizoarekin',
    cantidadesPara: 'Kantitateak', raciones: 'anoarentzat',
    ingredientes: 'Osagaiak',
    ayudaDespensa: 'Ez da beharrezkoa olioa, gatza edo espeziak jartzea, etxean beti badituzu.',
    anadirIngrediente: '＋ Gehitu osagaia',
    guardar: 'Gorde', borrarPlato: 'Ezabatu platera',
    ingrediente: 'Osagaia', quitar: 'Kendu', cantidad: 'Kantitatea', anadir: 'Gehitu',
    faltaNombre: 'Jarri izen bat plateari',
    racionesMal: 'Anoak 0 baino gehiago izan behar dira',
    faltaCantidad: '«{n}»: kantitatea falta da',
    platoGuardado: 'Platera gordeta',
    confirmBorrar: '«{n}» ezabatu?',
    avisoUsos: '\nMenuko {n} otordutatik ere kenduko da.',

    listaCompra: 'Erosketa-zerrenda',
    resumen: '{c} otordu planifikatuta · {n} anorentzat',
    cambiar: 'aldatu',
    listaVacia: 'Aste honetako menuan ez dago platerik. <a href="#menu">Planifikatu menua</a>.',
    anadidoMano: 'Eskuz gehitua',
    extraEj: 'Esnea, sukaldeko papera…',
    compartirLista: 'Partekatu zerrenda',
    ocultarCogido: 'Ezkutatu hartutakoak', mostrarCogido: 'Erakutsi hartutakoak',
    desmarcar: 'Desmarkatu dena',
    compraSemana: '🛒 Erosketak, {s} astea',
    listaCopiada: 'Zerrenda arbelean kopiatu da',
    noCompartir: 'Ezin izan da partekatu',

    idioma: 'Hizkuntza',
    enCasa: 'Etxean gara',
    adultos: 'Helduak', ninos: 'Haurrak',
    ninoComeComo: 'Haur baten anoa', adultosSufijo: 'helduren baliokidea',
    total: 'Guztira: <strong id="total">{n}</strong> anoa otordu bakoitzeko. Errezeten kantitateak zenbaki honetara egokitzen dira.',
    dondeDatos: 'Non gordetzen diren datuak',
    conectadoComo: '☁︎ Supabasera konektatuta: <strong>{e}</strong>. Kontu horrekin sartzen zaren gailu guztietan partekatzen dira datuak.',
    desconectar: 'Deskonektatu (itzuli modu lokalera)',
    soloDispositivo: '📱 Oraingoz datuak <strong>gailu honetan bakarrik</strong> gordetzen dira. Konektatu Supabase hodeian izateko eta partekatzeko.',
    urlProyecto: 'Proiektuaren URLa', clavePublica: 'Gako publikoa (anon key)',
    email: 'Posta elektronikoa', contrasena: 'Pasahitza',
    conectar: 'Konektatu', conectando: 'Konektatzen…',
    copiaSeguridad: 'Segurtasun-kopia',
    descargarCopia: 'Deskargatu kopia (JSON)', restaurarCopia: 'Leheneratu kopia…',
    instalar: 'iPhonean instalatu',
    instalarAyuda: 'Safarin, sakatu <strong>Partekatu</strong> (gezia duen karratua) → <strong>Gehitu hasierako pantailan</strong>.',
    confirmDesconectar: 'Saioa itxiko da eta aplikazioak gailu honetan gordetako datuak erabiliko ditu berriro. Supabaseko datuak ez dira ezabatzen.',
    rellenaCampos: 'Bete lau eremuak',
    confirmSubir: 'Supabaseko datu-basea hutsik dago. Gailu honetan dituzun platerak eta menuak igo?',
    conectado: 'Supabasera konektatuta',
    noConectar: 'Ezin izan da konektatu: {m}',
    formatoMal: 'formatu baliogabea',
    confirmRestaurar: 'Gailu honetako datu guztiak kopiakoekin ordeztuko dira. Jarraitu?',
    copiaRestaurada: 'Kopia leheneratuta',
    noLeerCopia: 'Ezin izan da kopia irakurri: {m}',
    sinConexion: 'Ez dago Supabaserekin konexiorik: {m}',
    noGuardar: 'Ezin izan da gorde: {m}',
    noSesion: 'Ez duzu saioa hasi',
    sesionCaducada: 'Saioa iraungi da. Sartu berriro Ezarpenetan.',
  },

  es: {
    'tab.menu': 'Menú', 'tab.platos': 'Platos', 'tab.lista': 'Lista', 'tab.ajustes': 'Ajustes',
    dias: ['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado', 'Domingo'],
    meses: ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sept', 'oct', 'nov', 'dic'],
    comida: 'Comida', cena: 'Cena',
    'unidad.ud': 'ud',
    secciones: {},

    semAnterior: 'Semana anterior', semSiguiente: 'Semana siguiente',
    verLista: '🛒 Ver lista de la compra',
    copiarSemana: 'Copiar menú de la semana anterior',
    vaciarSemana: 'Vaciar esta semana',
    semanaAnteriorVacia: 'La semana anterior está vacía',
    confirmSustituir: 'Se sustituirá el menú de esta semana. ¿Continuar?',
    confirmVaciar: '¿Vaciar el menú de esta semana?',

    buscar: 'Buscar plato o ingrediente…',
    sinIngredientes: 'Sin ingredientes',
    noPlatos: 'No hay platos',
    nuevoPlatoBtn: '＋ Nuevo plato',
    nuevoPlato: 'Nuevo plato', editarPlato: 'Editar plato',
    nombre: 'Nombre', nombreEj: 'Ej.: Lentejas con chorizo',
    cantidadesPara: 'Las cantidades son para', raciones: 'raciones',
    ingredientes: 'Ingredientes',
    ayudaDespensa: 'No hace falta poner aceite, sal ni especias si siempre los tienes en casa.',
    anadirIngrediente: '＋ Añadir ingrediente',
    guardar: 'Guardar', borrarPlato: 'Borrar plato',
    ingrediente: 'Ingrediente', quitar: 'Quitar', cantidad: 'Cantidad', anadir: 'Añadir',
    faltaNombre: 'Ponle un nombre al plato',
    racionesMal: 'Las raciones tienen que ser mayor que 0',
    faltaCantidad: 'Falta la cantidad de «{n}»',
    platoGuardado: 'Plato guardado',
    confirmBorrar: '¿Borrar «{n}»?',
    avisoUsos: '\nSe quitará también de {n} comida(s) del menú.',

    listaCompra: 'Lista de la compra',
    resumen: '{c} comida(s) planificada(s) · para {n} raciones',
    cambiar: 'cambiar',
    listaVacia: 'No hay platos en el menú de esta semana. <a href="#menu">Planifica el menú</a>.',
    anadidoMano: 'Añadido a mano',
    extraEj: 'Leche, papel de cocina…',
    compartirLista: 'Compartir lista',
    ocultarCogido: 'Ocultar lo ya cogido', mostrarCogido: 'Mostrar lo ya cogido',
    desmarcar: 'Desmarcar todo',
    compraSemana: '🛒 Compra semana {s}',
    listaCopiada: 'Lista copiada al portapapeles',
    noCompartir: 'No se pudo compartir',

    idioma: 'Idioma',
    enCasa: 'En casa somos',
    adultos: 'Adultos', ninos: 'Niños',
    ninoComeComo: 'Un niño come como', adultosSufijo: 'adultos',
    total: 'Total: <strong id="total">{n}</strong> raciones por comida. Las cantidades de las recetas se ajustan a este número.',
    dondeDatos: 'Dónde se guardan los datos',
    conectadoComo: '☁︎ Conectado a Supabase como <strong>{e}</strong>. Los datos se comparten entre todos los dispositivos donde entres con esa cuenta.',
    desconectar: 'Desconectar (volver a modo local)',
    soloDispositivo: '📱 Ahora mismo los datos se guardan <strong>solo en este dispositivo</strong>. Conecta Supabase para tenerlos en la nube y compartirlos.',
    urlProyecto: 'URL del proyecto', clavePublica: 'Clave pública (anon key)',
    email: 'Email', contrasena: 'Contraseña',
    conectar: 'Conectar', conectando: 'Conectando…',
    copiaSeguridad: 'Copia de seguridad',
    descargarCopia: 'Descargar copia (JSON)', restaurarCopia: 'Restaurar copia…',
    instalar: 'Instalar en el iPhone',
    instalarAyuda: 'En Safari, pulsa <strong>Compartir</strong> (el cuadrado con la flecha) → <strong>Añadir a pantalla de inicio</strong>.',
    confirmDesconectar: 'Se cerrará la sesión y la app volverá a usar los datos guardados en este dispositivo. Los datos de Supabase no se borran.',
    rellenaCampos: 'Rellena los cuatro campos',
    confirmSubir: 'La base de datos de Supabase está vacía. ¿Subir los platos y menús que tienes en este dispositivo?',
    conectado: 'Conectado a Supabase',
    noConectar: 'No se pudo conectar: {m}',
    formatoMal: 'formato no válido',
    confirmRestaurar: 'Se sustituirán todos los datos de este dispositivo por los de la copia. ¿Continuar?',
    copiaRestaurada: 'Copia restaurada',
    noLeerCopia: 'No se pudo leer la copia: {m}',
    sinConexion: 'Sin conexión con Supabase: {m}',
    noGuardar: 'No se pudo guardar: {m}',
    noSesion: 'No has iniciado sesión',
    sesionCaducada: 'La sesión ha caducado. Vuelve a entrar en Ajustes.',
  },
};

const IDIOMA_KEY = 'ms.idioma';
let idioma = localStorage.getItem(IDIOMA_KEY) || 'eu';
if (!TXT[idioma]) idioma = 'eu';

export const getIdioma = () => idioma;
export function setIdioma(i) {
  if (!TXT[i]) return;
  idioma = i;
  localStorage.setItem(IDIOMA_KEY, i);
  document.documentElement.lang = i;
}
document.documentElement.lang = idioma;

// t('clave', { n: 3 }) → texto con {n} sustituido
export function t(clave, vars = {}) {
  const v = TXT[idioma][clave] ?? TXT.es[clave] ?? clave;
  return typeof v === 'string' ? v.replace(/\{(\w+)\}/g, (_, k) => vars[k] ?? '') : v;
}

// Las secciones y la unidad "ud" se guardan en castellano en la base de datos;
// solo se traducen al mostrarlas.
export const tSeccion = s => TXT[idioma].secciones[s] || s;
export const tUnidad = u => (u === 'ud' ? t('unidad.ud') : u);
