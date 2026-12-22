// Logica del efecto, sin nada de pantalla: asi se puede probar sola (ver pruebas/).
// Los codigos viven solo en memoria: no se guardan en disco ni se envian a ningun lado.

export const MAX_LISTA = 15;

export const CFG_INICIAL = {
  modo: 'manual',        // cuando queda listo para abrir: manual | tiempo | intento | codigo
  metodo: 'codigo',      // con que se abre: codigo | huella | rostro
  segundos: 15,          // modo tiempo
  intento: 3,            // modo intento
  obligado: '',          // modo codigo: el unico que abre
  segundosRostro: 8,     // metodo rostro
  digitos: '4',          // largo del codigo: 4 | 6 | libre
  minDigitos: 4,         // solo con largo libre

  idioma: 'en',
  portada: true,         // pantalla con reloj antes del PIN
  reloj: true,           // dibujar hora y fecha en ella
  altura: 9,             // espacio bajo el teclado, en % de la pantalla
  barra: true,
  hora24: false,
  altoBarra: 4,          // % del alto de la captura que ocupa su barra de estado
  desenfoque: 14,
  oscurecer: 35,

  nota: true,
  notaTitulo: 'Recordatorio',
  notaTexto: 'Alguien va a abrir mi teléfono al primer impulso.\n\nEl código que va a elegir es {codigo}.',
  notaTextoSinCodigo: 'Alguien va a abrir mi teléfono sin saber el código.\n\nNunca he registrado a esa persona.',
  notaDias: 1,
  notaHora: '21:14',
  notaIcono: null,       // {x, y} en fracciones de pantalla; null = cualquier parte

  asomar: true,
  dosDedos: false,
  vibrar: true,
  volumen: 0,
  ayudas: false,
};

// Cuantos digitos acepta la casilla y desde cuantos se puede tocar OK.
export function largos(cfg) {
  return cfg.digitos === 'libre' ? { min: cfg.minDigitos, max: 16 } : { min: Number(cfg.digitos), max: Number(cfg.digitos) };
}

// Ajustes de largo con los que se puede teclear ese codigo; vacio si ya se puede.
export function largoPara(cfg, codigo) {
  const n = codigo.length, { min, max } = largos(cfg);
  if (n >= min && n <= max) return {};
  if (n === 4 || n === 6) return { digitos: String(n) };
  return { digitos: 'libre', minDigitos: Math.min(cfg.minDigitos, n) };
}

export function crearMotor(cfg, { ahora = () => Date.now(), alAbrir = () => {} } = {}) {
  let lista, primero, abridor, fallidos, intentos, armado, candado, abierto, apertura, limiteArmado, limiteRostro;

  function limpiar() {
    lista = []; primero = null; abridor = null; fallidos = new Set(); intentos = 0;
    candado = null; abierto = false; apertura = null;
    limiteArmado = null; limiteRostro = null;
    armado = false;
    revisarIntento();
  }

  const unicoCodigo = () => candado ?? (cfg.modo === 'codigo' && cfg.obligado ? cfg.obligado : null);

  function revisarIntento() {
    if (cfg.modo === 'intento' && intentos >= cfg.intento - 1) armado = true;
  }

  function anotar(codigo) {
    primero ??= codigo;
    lista.unshift(codigo);
    // Al llenarse se quita el segundo mas viejo: el primero de la ronda nunca se pierde.
    if (lista.length > MAX_LISTA) lista.splice(MAX_LISTA - 1, 1);
  }

  function abrir(metodo, codigo = null) {
    abierto = true; armado = false; limiteArmado = null; limiteRostro = null;
    apertura = { metodo, codigo };
    abridor = codigo ?? abridor;
    alAbrir(apertura);
  }

  function pulso() {
    if (abierto) return;
    if (limiteArmado !== null && ahora() >= limiteArmado) { limiteArmado = null; armado = true; }
    if (limiteRostro !== null && ahora() >= limiteRostro) abrir('rostro');
  }

  // Cada tecla reinicia la cuenta: el telefono solo queda listo cuando nadie lo toca.
  function tecla() {
    pulso();
    if (!abierto && cfg.modo === 'tiempo' && !armado && !unicoCodigo()) limiteArmado = ahora() + cfg.segundos * 1000;
  }

  function enviar(codigo) {
    pulso();
    if (abierto) return true;
    const unico = unicoCodigo();
    // Un codigo que ya fallo no puede abrir despues: seria la pista de que la pantalla es falsa.
    const abre = unico ? codigo === unico : armado && cfg.metodo === 'codigo' && !fallidos.has(codigo);
    anotar(codigo);
    if (abre) { abrir('codigo', codigo); return true; }
    fallidos.add(codigo);
    const estabaArmado = armado;
    intentos++;
    if (!unico) {
      revisarIntento();
      tecla();
      if (cfg.metodo === 'rostro' && estabaArmado && limiteRostro === null) limiteRostro = ahora() + cfg.segundosRostro * 1000;
    }
    return false;
  }

  function huella() {
    pulso();
    if (abierto) return true;
    if (cfg.metodo !== 'huella' || !armado || unicoCodigo()) return false;
    abrir('huella');
    return true;
  }

  // Boton secreto. Devuelve true si queda listo, false si se cancela, null si no aplica.
  function alternar() {
    pulso();
    if (abierto || unicoCodigo()) return null;
    armado = !armado;
    limiteArmado = null;
    limiteRostro = armado && cfg.metodo === 'rostro' ? ahora() + cfg.segundosRostro * 1000 : null;
    return armado;
  }

  // Vuelve a bloquear sin borrar: desde ahora solo abre el codigo que ya abrio.
  function rebloquear() {
    if (!abierto) return;
    candado = apertura.codigo;
    abierto = false; armado = false; intentos = 0;
    limiteArmado = null; limiteRostro = null;
  }

  const faltan = limite => (limite === null ? null : Math.max(0, Math.ceil((limite - ahora()) / 1000)));

  limpiar();
  return {
    tecla, enviar, huella, alternar, pulso, rebloquear, nuevaRonda: limpiar,
    get estado() {
      return {
        lista: [...lista], primero, abridor: unicoCodigo() ?? abridor, intentos, armado, abierto, apertura, unico: unicoCodigo(),
        faltanArmado: faltan(limiteArmado), faltanRostro: faltan(limiteRostro),
      };
    },
  };
}

// ---------- Lectura de codigos ----------

const MESES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
const DIAS = [31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
// [ultimo dia del signo que empieza el mes, ese signo]
const SIGNOS = [[19, 'Capricornio'], [18, 'Acuario'], [20, 'Piscis'], [19, 'Aries'], [20, 'Tauro'], [20, 'Géminis'],
  [22, 'Cáncer'], [22, 'Leo'], [22, 'Virgo'], [22, 'Libra'], [21, 'Escorpio'], [21, 'Sagitario']];

export function signo(dia, mes) {
  const [ultimo, nombre] = SIGNOS[mes - 1];
  return dia <= ultimo ? nombre : SIGNOS[mes % 12][1];
}

const fechaValida = (d, m) => m >= 1 && m <= 12 && d >= 1 && d <= DIAS[m - 1];
const textoFecha = (d, m) => `${d} ${MESES[m - 1]} · ${signo(d, m)}`;

// Que podria significar el codigo (cumpleaños o año). Cadena vacia si no parece nada.
export function interpretar(codigo, anioActual = new Date().getFullYear()) {
  const n = (a, b) => Number(codigo.slice(a, b));
  const esAnio = a => a >= anioActual - 100 && a <= anioActual;
  const partes = [];
  if (![4, 6, 8].includes(codigo.length)) return '';
  const a = n(0, 2), b = n(2, 4);
  let cola = '';
  if (codigo.length === 6) cola = ` · ’${codigo.slice(4)}`;
  if (codigo.length === 8) { if (!esAnio(n(4, 8))) return ''; cola = ` · ${codigo.slice(4)}`; }
  if (fechaValida(a, b)) partes.push(textoFecha(a, b) + cola);
  else if (fechaValida(b, a)) partes.push(textoFecha(b, a) + cola);
  if (codigo.length === 4 && esAnio(n(0, 4))) partes.push(`año ${codigo} (${anioActual - n(0, 4)})`);
  return partes.join(' / ');
}

// Vibracion que "dice" el codigo: larga = 5, corta = 1, muy larga = 0.
export function patronVibracion(codigo) {
  const patron = [];
  for (const c of codigo.slice(0, 8)) {
    const d = Number(c);
    const golpes = d === 0 ? [1000] : [...Array(Math.floor(d / 5)).fill(420), ...Array(d % 5).fill(90)];
    golpes.forEach((g, i) => patron.push(g, i === golpes.length - 1 ? 850 : 220));
  }
  patron.pop();
  return patron;
}

export function rellenar(texto, { codigo = '', intentos = 0 } = {}) {
  return texto.replaceAll('{codigo}', () => codigo).replaceAll('{intentos}', () => String(intentos));
}
