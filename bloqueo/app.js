import { crearMotor, CFG_INICIAL, largos, largoPara, interpretar, patronVibracion, rellenar } from './motor.js';

const $ = id => document.getElementById(id);
const tel = $('tel'), bloqueo = $('bloqueo'), inicio = $('inicio'), notaVista = $('notaVista'), ajustes = $('ajustes'), marcar = $('marcar');

// ---------- Datos guardados en el telefono (ajustes e imagenes, nunca codigos) ----------

const LLAVE = 'atajos.cfg';
const cfg = { ...CFG_INICIAL };
const primeraVez = !localStorage.getItem(LLAVE);
try { Object.assign(cfg, JSON.parse(localStorage.getItem(LLAVE))); } catch { /* ajustes dañados: se usan los iniciales */ }
const guardar = () => localStorage.setItem(LLAVE, JSON.stringify(cfg));

const bd = new Promise((ok, mal) => {
  const r = indexedDB.open('atajos', 1);
  r.onupgradeneeded = () => r.result.createObjectStore('img');
  r.onsuccess = () => ok(r.result);
  r.onerror = () => mal(r.error);
});
const leerImg = async clave => {
  const pedido = (await bd).transaction('img').objectStore('img').get(clave);
  return new Promise((ok, mal) => { pedido.onsuccess = () => ok(pedido.result); pedido.onerror = () => mal(pedido.error); });
};
const guardarImg = async (clave, blob) => {
  const t = (await bd).transaction('img', 'readwrite');
  t.objectStore('img').put(blob, clave);
  return new Promise((ok, mal) => { t.oncomplete = ok; t.onerror = t.onabort = () => mal(t.error); });
};

// ---------- Textos del bloqueo ----------

const TEXTOS = {
  en: { pedir: 'Enter PIN', mal: 'Incorrect PIN', emergencia: 'EMERGENCY CALL', huellaMal: 'No match', pista: 'Swipe up to open', rostro: 'Face recognised' },
  es: { pedir: 'Introduzca el PIN', mal: 'PIN incorrecto', emergencia: 'LLAMADA DE EMERGENCIA', huellaMal: 'No hay coincidencia', pista: 'Desliza hacia arriba para abrir', rostro: 'Rostro reconocido' },
};
const tx = () => TEXTOS[cfg.idioma];

// ---------- Vibracion y sonido ----------

const vibrar = p => navigator.vibrate?.(p);
let audio;
function sonar() {
  if (!cfg.volumen) return;
  audio ??= new AudioContext();
  audio.resume();
  const t = audio.currentTime, o = audio.createOscillator(), g = audio.createGain();
  o.frequency.setValueAtTime(1900, t);
  o.frequency.exponentialRampToValueAtTime(700, t + 0.02);
  g.gain.setValueAtTime(cfg.volumen / 100, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + 0.035);
  o.connect(g).connect(audio.destination);
  o.start(t); o.stop(t + 0.04);
}

// ---------- Teclado ----------

const LETRAS = ['', 'ABC', 'DEF', 'GHI', 'JKL', 'MNO', 'PQRS', 'TUV', 'WXYZ'];
const BORRAR = '<svg viewBox="0 0 28 18"><path fill-rule="evenodd" d="M9 0h16a3 3 0 0 1 3 3v12a3 3 0 0 1-3 3H9L0 9zM13.6 4.2 12.2 5.6 15.6 9l-3.4 3.4 1.4 1.4L17 10.4l3.4 3.4 1.4-1.4L18.4 9l3.4-3.4-1.4-1.4L17 7.6z"/></svg>';
$('teclas').innerHTML =
  LETRAS.map((l, i) => `<button data-tocar="d${i + 1}"><b>${i + 1}</b><small>${l}</small></button>`).join('') +
  `<button data-tocar="borrar" data-mantener="sentir" aria-label="Borrar">${BORRAR}</button>` +
  '<button data-tocar="d0"><b>0</b></button><button class="ok" id="ok" data-tocar="ok">OK</button>';

let escrito = '';
const motor = crearMotor(cfg, { alAbrir });

function pintarCaja(mensaje = tx().pedir) {
  $('mensaje').textContent = mensaje;
  $('caja').innerHTML = '<i></i>'.repeat(escrito.length);
  $('ok').classList.toggle('si', escrito.length >= largos(cfg).min);
}

function fallar(mensaje) {
  escrito = '';
  pintarCaja(mensaje);
  $('panel').classList.remove('mal');
  void $('panel').offsetWidth;
  $('panel').classList.add('mal');
  if (cfg.vibrar) vibrar([60, 60, 60]);
}

const acciones = {
  borrar() { motor.tecla(); escrito = escrito.slice(0, -1); pintarCaja(); },
  ok() {
    if (escrito.length < largos(cfg).min) return;
    if (!motor.enviar(escrito)) fallar(tx().mal);
  },
  alternar() {
    const listo = motor.alternar();
    if (listo !== null) vibrar(listo ? 25 : [25, 90, 25]);
  },
  // Cambia entre 4 y 6 sin tocar la ronda; el telefono vibra 4 o 6 veces para confirmarlo.
  digitos() {
    if (motor.estado.unico) return;
    cambiar('digitos', cfg.digitos === '4' ? '6' : '4');
    escrito = '';
    pintarCaja();
    vibrar(Array(Number(cfg.digitos) * 2 - 1).fill(0).map((_, i) => (i % 2 ? 110 : 35)));
  },
  // Con algo escrito, mantener borrar vacia la casilla, como en un telefono real.
  sentir() {
    if (escrito) { escrito = ''; pintarCaja(); return; }
    const ultimo = motor.estado.lista[0];
    if (ultimo) vibrar(patronVibracion(ultimo));
  },
  limpiar() { nuevaRonda(); vibrar(25); },
  huella() { if (!motor.huella()) fallar(tx().huellaMal); },
  ajustes: abrirAjustes,
};
for (let d = 0; d <= 9; d++) acciones['d' + d] = () => {
  if (escrito.length >= largos(cfg).max) return;
  motor.tecla();
  escrito += d;
  pintarCaja();
};

function nuevaRonda() {
  motor.nuevaRonda();
  mostrarBloqueo();
}

function mostrarBloqueo() {
  escrito = '';
  pintarCaja();
  notaVista.hidden = true;
  bloqueo.className = cfg.portada ? 'enPortada' : '';
  bloqueo.style.transform = '';
  inicio.hidden = true;
  inicio.style.transform = '';
  dedosInicio.clear();
  arrastreInicio = null;
  $('asomo').hidden = true;
  latido();
}

const enPortada = () => bloqueo.classList.contains('enPortada');
function irAlPin() { bloqueo.classList.remove('enPortada'); }
function volverAPortada() {
  if (!cfg.portada || motor.estado.abierto) return;
  escrito = '';
  pintarCaja();
  bloqueo.classList.add('enPortada');
}

// ---------- Gestos en el bloqueo ----------
// Cada dedo se sigue por separado: escribir rapido con dos pulgares no pierde teclas.

const dedos = new Map();
let arrastre = null, relojAsomo;

bloqueo.addEventListener('pointerdown', e => {
  if (motor.estado.abierto) return;
  bloqueo.setPointerCapture(e.pointerId);
  const el = e.target.closest('[data-tocar],[data-mantener]');
  const dedo = { x: e.clientX, y: e.clientY, el };
  dedos.set(e.pointerId, dedo);
  if (!el) return;
  el.classList.add('toca');
  if (/^(d\d|borrar|ok)$/.test(el.dataset.tocar ?? '')) { if (cfg.vibrar) vibrar(12); sonar(); }
  const { mantener } = el.dataset;
  if (mantener) dedo.reloj = setTimeout(() => {
    dedo.hecho = true;
    el.classList.remove('toca');
    acciones[mantener]();
  }, mantener === 'huella' ? 450 : 650);
});

bloqueo.addEventListener('pointermove', e => {
  const dedo = dedos.get(e.pointerId);
  if (!dedo || dedo.hecho) return;
  const dy = e.clientY - dedo.y;
  const dx = e.clientX - dedo.x;
  if (!dedo.movido && Math.hypot(dx, dy) > 14) {
    dedo.movido = true;
    dedo.lateral = Math.abs(dx) > Math.abs(dy);
    clearTimeout(dedo.reloj);
    dedo.el?.classList.remove('toca');
  }
  if (!dedo.movido) return;
  dedo.dx = dx;
  dedo.dy = dy;
  if (enPortada()) {
    const sube = Math.min(0, dy);
    $('portada').classList.add('sigue');
    $('portada').style.cssText = `transform:translateY(${sube / 3}px);opacity:${Math.max(0, 1 + sube / 320)}`;
    return;
  }
  if (!cfg.asomar || (dedo.lateral && arrastre === null)) return;
  if (arrastre === null && dedos.size >= (cfg.dosDedos ? 2 : 1)) {
    arrastre = e.pointerId;
    // Con dos dedos, el otro tampoco debe terminar escribiendo una tecla.
    for (const d of dedos.values()) { d.movido = true; clearTimeout(d.reloj); d.el?.classList.remove('toca'); }
    pintarAsomo();
    clearTimeout(relojAsomo);
    $('asomo').hidden = false;
    bloqueo.classList.remove('vuelve');
  }
  if (arrastre === e.pointerId) {
    const tope = tel.clientHeight * 0.45;
    bloqueo.style.transform = `translateY(${Math.max(-tope, Math.min(tope, dy))}px)`;
  }
});

function soltar(e) {
  const dedo = dedos.get(e.pointerId);
  if (!dedo) return;
  dedos.delete(e.pointerId);
  clearTimeout(dedo.reloj);
  dedo.el?.classList.remove('toca');
  $('portada').classList.remove('sigue');
  $('portada').style.cssText = '';
  if (arrastre === null && dedo.dx !== undefined && e.type === 'pointerup') {
    if (enPortada()) { if (dedo.dy < -50) irAlPin(); return; }
    // Un dedo hacia abajo solo vuelve cuando no se usa para ver los codigos.
    const baja = !dedo.lateral && dedo.dy > 60 && (cfg.dosDedos || !cfg.asomar);
    if (baja || (dedo.lateral && Math.abs(dedo.dx) > 50)) { volverAPortada(); return; }
  }
  if (arrastre === e.pointerId) {
    arrastre = null;
    bloqueo.classList.add('vuelve');
    bloqueo.style.transform = '';
    // Los codigos solo existen en pantalla mientras se deslizan: nunca detras del inicio.
    relojAsomo = setTimeout(() => { $('asomo').hidden = true; }, 240);
    return;
  }
  if (e.type === 'pointerup' && !dedo.movido && !dedo.hecho && dedo.el?.dataset.tocar) {
    acciones[dedo.el.dataset.tocar]();
    latido();
  }
}
bloqueo.addEventListener('pointerup', soltar);
bloqueo.addEventListener('pointercancel', soltar);

const textoDigitos = () => (cfg.digitos === 'libre' ? 'largo libre' : `${cfg.digitos} dígitos`);

function pintarAsomo() {
  const { lista, primero, abridor, unico, armado, faltanArmado, faltanRostro } = motor.estado;
  // Azul: el primero de la ronda. Verde: el que abre. Si es el mismo, verde con un punto azul.
  const pintar = c => `<b class="${c === primero ? 'primero' : ''} ${c === abridor ? 'abridor' : ''}">${c}</b>`;
  const estado = unico ? `<span class="abridor">solo abre con ${unico}</span>`
    : faltanRostro !== null ? `abre en ${faltanRostro} s`
    : armado ? 'listo para abrir'
    : faltanArmado !== null ? `listo en ${faltanArmado} s` : 'sin preparar';
  $('asomoArriba').innerHTML = `${lista[0] ? pintar(lista[0]) : '<b>—</b>'}<small>${lista[0] ? interpretar(lista[0]) : ''}</small><small>${estado} · ${textoDigitos()}</small>`;
  $('asomoLista').innerHTML = lista.map(c => `<li>${pintar(c)}<small>${interpretar(c)}</small></li>`).join('');
}

// ---------- Abrir ----------

let abiertoEn = 0;
function alAbrir({ metodo }) {
  const entrar = () => {
    if (!motor.estado.abierto) return;
    inicio.hidden = false;
    inicio.classList.remove('entra');
    void inicio.offsetWidth;
    inicio.classList.add('entra');
    bloqueo.classList.add('abre');
    abiertoEn = Date.now();
    latido();
  };
  // Si alguien esta mirando los codigos justo cuando se abre, se cierra esa vista primero.
  arrastre = null;
  for (const d of dedos.values()) { d.movido = true; clearTimeout(d.reloj); }
  bloqueo.style.transform = '';
  $('asomo').hidden = true;
  if (metodo === 'rostro') { $('mensaje').textContent = tx().rostro; setTimeout(entrar, 450); } else entrar();
}

// En el inicio la gente desliza por costumbre: ahi los codigos piden siempre dos dedos.
const dedosInicio = new Map();
let arrastreInicio = null;
inicio.addEventListener('pointerdown', e => {
  inicio.setPointerCapture(e.pointerId);
  dedosInicio.set(e.pointerId, e.clientY);
  if (dedosInicio.size < 2) return;
  cancelarToque();
  if (!cfg.asomar || arrastreInicio !== null) return;
  arrastreInicio = e.pointerId;
  pintarAsomo();
  clearTimeout(relojAsomo);
  $('asomo').hidden = false;
  inicio.classList.remove('entra', 'vuelve');
});
inicio.addEventListener('pointermove', e => {
  if (e.pointerId !== arrastreInicio) return;
  const tope = tel.clientHeight * 0.45;
  inicio.style.transform = `translateY(${Math.max(-tope, Math.min(tope, e.clientY - dedosInicio.get(e.pointerId)))}px)`;
});
function soltarInicio(e) {
  dedosInicio.delete(e.pointerId);
  if (e.pointerId !== arrastreInicio) return;
  arrastreInicio = null;
  inicio.classList.add('vuelve');
  inicio.style.transform = '';
  relojAsomo = setTimeout(() => { $('asomo').hidden = true; }, 240);
}
inicio.addEventListener('pointerup', soltarInicio);
inicio.addEventListener('pointercancel', soltarInicio);

let toqueInicio = null;
inicio.addEventListener('pointerdown', e => {
  if (dedosInicio.size > 1 || Date.now() - abiertoEn < 450) return;
  const r = tel.getBoundingClientRect();
  const x = (e.clientX - r.left) / r.width, y = (e.clientY - r.top) / r.height;
  toqueInicio = { x, y, cx: e.clientX, cy: e.clientY };
  const este = toqueInicio;
  este.reloj = setTimeout(() => {
    toqueInicio = null;
    vibrar(25);
    if (y < 0.5) nuevaRonda();
    else { motor.rebloquear(); mostrarBloqueo(); }
  }, 900);
});
const cancelarToque = () => { clearTimeout(toqueInicio?.reloj); toqueInicio = null; };
inicio.addEventListener('pointermove', e => {
  if (toqueInicio && Math.hypot(e.clientX - toqueInicio.cx, e.clientY - toqueInicio.cy) > 16) cancelarToque();
});
inicio.addEventListener('pointercancel', cancelarToque);
inicio.addEventListener('pointerup', () => {
  if (!toqueInicio) return;
  const { x, y } = toqueInicio;
  cancelarToque();
  if (!cfg.nota) return;
  const i = cfg.notaIcono;
  const proporcion = tel.clientHeight / tel.clientWidth;
  if (!i || Math.hypot(x - i.x, (y - i.y) * proporcion) < 0.12) abrirNota(x, y);
});

function abrirNota(x, y) {
  const { apertura, intentos } = motor.estado;
  const fecha = new Date();
  fecha.setDate(fecha.getDate() - cfg.notaDias);
  const [h, m] = cfg.notaHora.split(':').map(Number);
  fecha.setHours(h || 0, m || 0);
  $('notaT').textContent = cfg.notaTitulo;
  $('notaF').textContent = fecha.toLocaleString('es', { weekday: 'long', day: 'numeric', month: 'long', hour: 'numeric', minute: '2-digit', hour12: !cfg.hora24 });
  $('notaP').textContent = apertura.codigo
    ? rellenar(cfg.notaTexto, { codigo: apertura.codigo, intentos: intentos + 1 })
    : cfg.notaTextoSinCodigo;
  notaVista.style.setProperty('--ox', x * 100 + '%');
  notaVista.style.setProperty('--oy', y * 100 + '%');
  notaVista.hidden = false;
  notaVista.classList.add('entra');
}
notaVista.querySelector('header').addEventListener('click', () => { notaVista.hidden = true; });

// ---------- Imagenes ----------

const imgs = { inicio: null, fondo: null };
let pendientes = {};   // imagenes elegidas en Ajustes que todavia no se guardan

async function cargarImg(clave) {
  const blob = pendientes[clave] ?? await leerImg(clave);
  imgs[clave] = blob ? await createImageBitmap(blob) : null;
  const mini = $(clave === 'inicio' ? 'miniInicio' : 'miniFondo');
  mini.hidden = !blob;
  if (blob) {
    // En canvas y no como blob: la politica de contenido de la web no admite imagenes blob.
    mini.width = 81;
    mini.height = 156;
    const { width: w, height: h } = imgs[clave];
    const e = Math.max(81 / w, 156 / h);
    mini.getContext('2d').drawImage(imgs[clave], (81 - w * e) / 2, 0, w * e, h * e);
  }
  if (clave === 'inicio') pintarCaptura(); else pintarFondo();
}

// Tapa la barra de estado de la captura estirando la franja que tiene justo debajo;
// encima va la barra en vivo, para que la hora nunca este atrasada.
function taparBarra(c) {
  const alto = Math.round(c.height * cfg.altoBarra / 100);
  c.getContext('2d').drawImage(c, 0, alto, c.width, 2, 0, 0, c.width, alto);
}
function pintarCaptura() {
  const img = imgs.inicio;
  $('aviso').hidden = !!img;
  for (const c of [$('captura'), $('marcarImg')]) {
    c.width = img?.width ?? 1;
    c.height = img?.height ?? 1;
    if (!img) continue;
    const g = c.getContext('2d', { willReadFrequently: true });
    g.drawImage(img, 0, 0);
    if (!cfg.barra) continue;
    taparBarra(c);
    const px = g.getImageData(0, 0, img.width, 1).data;
    let luz = 0;
    for (let i = 0; i < px.length; i += 4) luz += 0.3 * px[i] + 0.59 * px[i + 1] + 0.11 * px[i + 2];
    $('barraInicio').style.color = luz / img.width > 165 ? '#1c1c1e' : '#fff';
  }
}

function pintarFondo() {
  const img = imgs.fondo;
  $('nitido').hidden = !img;
  if (img && $('nitido').imagen !== img) {
    const n = $('nitido'), e = Math.min(1, 1440 / img.width);
    n.imagen = img;
    n.width = img.width * e; n.height = img.height * e;
    n.getContext('2d').drawImage(img, 0, 0, n.width, n.height);
    // Sin reloj dibujado, el fondo es una captura y trae su barra vieja.
    if (cfg.barra && !cfg.reloj) taparBarra(n);
  }
  $('fondo').classList.toggle('propio', !!img);
  $('velo').style.opacity = cfg.oscurecer / 100;
  const cont = $('fondoImg');
  cont.replaceChildren();
  cont.style.filter = img ? `blur(${cfg.desenfoque}px)` : '';
  if (!img) return;
  const c = document.createElement('canvas');
  const escala = Math.min(1, 540 / img.width);
  c.width = img.width * escala; c.height = img.height * escala;
  c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
  c.style.cssText = 'width:100%;height:100%;object-fit:cover';
  cont.append(c);
}

let subiendo;
$('archivo').addEventListener('change', async e => {
  const archivo = e.target.files[0];
  e.target.value = '';
  if (!archivo) return;
  try {
    (await createImageBitmap(archivo)).close();
    pendientes[subiendo] = archivo;
    if (subiendo === 'inicio') cfg.notaIcono = null;
    await cargarImg(subiendo);
    pintarAjustes();
  } catch {
    alert('No se pudo usar esa imagen. Prueba con una captura en PNG o JPG.');
  }
});

// ---------- Barra de estado en vivo ----------

let bateria = null;
navigator.getBattery?.().then(b => { bateria = b; pintarBarras(); b.onlevelchange = b.onchargingchange = pintarBarras; });

let barraPrevia;
function pintarBarras() {
  const ahora = new Date();
  const h = cfg.hora24 ? String(ahora.getHours()).padStart(2, '0') : ahora.getHours() % 12 || 12;
  const hora = `${h}:${String(ahora.getMinutes()).padStart(2, '0')}`;
  const datos = navigator.connection?.type === 'cellular';
  const nivel = bateria ? Math.round(bateria.level * 100) : null;
  const wifi = '<svg viewBox="0 0 24 24"><path d="M12 20 1 7.5a16 16 0 0 1 22 0z"/></svg>';
  const senal = '<svg viewBox="0 0 24 24"><path d="M2 21 21 2v19z"/></svg>';
  const pila = nivel === null ? '' : `${nivel}%<svg viewBox="0 0 14 24"><path fill-rule="evenodd" d="M5 1h4v2h2a2 2 0 0 1 2 2v16a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h2zM3 5v${(16 * (100 - nivel) / 100).toFixed(1)}h8V5z"/></svg>`;
  $('reloj').textContent = hora;
  $('fecha').textContent = ahora.toLocaleDateString(cfg.idioma === 'es' ? 'es' : 'en-US', { weekday: 'long', day: 'numeric', month: 'long' });
  const html = cfg.barra ? `<b>${hora}</b><span>${datos ? '' : wifi}${senal}${pila}</span>` : '';
  if (html === barraPrevia) return;
  barraPrevia = html;
  for (const b of document.querySelectorAll('.barra')) b.innerHTML = html;
}

// ---------- Latido: cuentas y senales ----------

function latido() {
  motor.pulso();
  const e = motor.estado;
  $('punto').className = e.faltanRostro !== null ? 'si cuenta' : e.armado ? 'si' : '';
  if (cfg.ayudas) {
    $('hud').textContent = textoDigitos() + '. ' + (e.unico ? `Solo abre con ${e.unico}`
      : e.faltanRostro !== null ? `Abre en ${e.faltanRostro} s`
      : e.armado ? 'Listo para abrir'
      : e.faltanArmado !== null ? `Listo en ${e.faltanArmado} s`
      : `Sin preparar, ${e.intentos} intentos`);
  }
  pintarBarras();
}
setInterval(latido, 200);

// ---------- Ajustes ----------

const RUTINAS = [
  ['Adivina mi código', 'Tocas la esquina y el siguiente código abre.', { modo: 'manual', metodo: 'codigo' }],
  ['Manos libres', 'El teléfono pasa de mano en mano. Cuando hablas un rato, queda listo solo.', { modo: 'tiempo', metodo: 'codigo' }],
  ['Código predicho', 'Solo abre con el código que tenías escrito en un sobre.', { modo: 'codigo' }],
  ['Huella imposible', 'La huella de un desconocido abre tu teléfono.', { modo: 'manual', metodo: 'huella' }],
  ['Rostro imposible', 'Un desconocido lo mira y se abre.', { modo: 'manual', metodo: 'rostro' }],
];
const MODO_AYUDA = {
  manual: 'Toca la esquina superior derecha cuando quieras.',
  tiempo: 'La cuenta empieza con la primera tecla y se reinicia con cada una.',
  intento: 'Los anteriores siempre fallan. Repetir un código que ya falló tampoco abre.',
  codigo: 'Ningún otro abre, por muchos que prueben.',
};
const METODO_AYUDA = {
  codigo: 'Abre el siguiente código que nadie haya probado.',
  huella: 'Aparece el icono de huella. Los códigos siempre fallan.',
  rostro: 'Con el botón secreto, la cuenta empieza al tocarlo. Con tiempo o intento, empieza en el siguiente código fallido.',
};

$('rutinas').innerHTML = RUTINAS.map(([t, d], i) => `<button data-i="${i}"><b>${t}</b><small>${d}</small></button>`).join('');
const coincide = r => Object.entries(r).every(([k, v]) => cfg[k] === v);

function cumple(regla) {
  return regla.split('&').every(p => {
    const [, clave, op, valor] = p.match(/^(\w+)(!?=)?(.*)$/);
    return op ? (cfg[clave] === valor) === (op === '=') : cfg[clave];
  });
}

const cuantosCambios = () => Object.keys(pendientes).length
  + Object.keys(cfg).filter(k => JSON.stringify(cfg[k]) !== JSON.stringify(previa[k])).length;

function pintarPie() {
  const n = cuantosCambios();
  if (n) $('pieGuardar').classList.remove('guardado');
  $('pieGuardar').hidden = !n && !$('pieGuardar').classList.contains('guardado');
  $('pieTexto').textContent = n ? (n === 1 ? '1 cambio sin guardar' : `${n} cambios sin guardar`) : 'Cambios guardados';
}

function pintarAjustes() {
  pintarPie();
  RUTINAS.forEach(([, , r], i) => $('rutinas').children[i].classList.toggle('si', coincide(r)));
  for (const el of ajustes.querySelectorAll('[data-cfg]')) {
    const v = cfg[el.dataset.cfg];
    if (el.classList.contains('sw')) {
      el.classList.toggle('si', v);
      el.setAttribute('role', 'switch');
      el.setAttribute('aria-checked', v);
      el.setAttribute('aria-label', el.parentElement.querySelector('label').textContent);
    } else if (el.classList.contains('seg')) {
      for (const b of el.children) { b.classList.toggle('si', b.dataset.v === v); b.setAttribute('aria-pressed', b.dataset.v === v); }
    } else {
      if (el !== document.activeElement || el.type === 'range') el.value = v;
      if (el.type === 'range') el.parentElement.querySelector('output').value = v;
    }
  }
  for (const el of ajustes.querySelectorAll('[data-si]')) el.hidden = !cumple(el.dataset.si);
  $('modoAyuda').textContent = MODO_AYUDA[cfg.modo];
  $('digitosAyuda').textContent = cfg.digitos === 'libre' ? 'Cada quien teclea los que quiera, hasta 16.' : `OK solo se activa con ${cfg.digitos} y no deja escribir más.`;
  $('metodoAyuda').textContent = METODO_AYUDA[cfg.metodo];
  $('iconoEstado').textContent = cfg.notaIcono ? 'Solo el icono que marcaste.' : 'Ahora mismo, cualquier parte de la pantalla.';
}

// Mientras Ajustes esta abierto, cfg es un borrador: se ve al momento, pero solo
// queda guardado al confirmar. `previa` es la copia a la que vuelve Descartar.
let previa = structuredClone(cfg);

// Estos cambian las reglas de la ronda en curso: al salir se empieza otra.
const REGLAS = ['modo', 'metodo', 'segundos', 'intento', 'obligado', 'segundosRostro'];
let reglasCambiaron = false;

function cambiar(clave, valor) {
  cfg[clave] = valor;
  if (ajustes.hidden) guardar();
  pintarAjustes();
  aplicar();
  if (['barra', 'altoBarra', 'reloj'].includes(clave)) { pintarCaptura(); $('nitido').imagen = null; pintarFondo(); }
  if (clave === 'desenfoque' || clave === 'oscurecer') pintarFondo();
}

function aplicar() {
  bloqueo.style.setProperty('--altura', cfg.altura);
  $('pista').textContent = tx().pista;
  $('reloj').hidden = $('fecha').hidden = !cfg.reloj;
  barraPrevia = null;
  tel.classList.toggle('ayudas', cfg.ayudas);
  $('emergencia').textContent = tx().emergencia;
  $('huella').hidden = cfg.metodo !== 'huella' || cfg.modo === 'codigo';
  pintarBarras();
}

ajustes.addEventListener('click', e => {
  const b = e.target.closest('button');
  if (!b) return;
  if (b.dataset.i) Object.entries(RUTINAS[b.dataset.i][2]).forEach(([k, v]) => cambiar(k, v));
  else if (b.dataset.subir) { subiendo = b.dataset.subir; $('archivo').click(); }
  else if (b.dataset.v) cambiar(b.parentElement.dataset.cfg, b.dataset.v);
  else if (b.classList.contains('sw')) cambiar(b.dataset.cfg, !cfg[b.dataset.cfg]);
});
ajustes.addEventListener('input', e => {
  const { cfg: clave } = e.target.dataset;
  if (!clave) return;
  let v = e.target.value;
  if (e.target.type === 'range') v = Number(v);
  if (clave === 'obligado') e.target.value = v = v.replace(/\D/g, '');
  cambiar(clave, v);
});

function abrirAjustes() {
  reglasCambiaron = false;
  previa = structuredClone(cfg);
  $('pieGuardar').classList.remove('guardado');
  pintarAjustes();
  ajustes.hidden = false;
  ajustes.scrollTop = 0;
}

async function guardarCambios() {
  try {
    for (const [clave, blob] of Object.entries(pendientes)) await guardarImg(clave, blob);
    guardar();
  } catch {
    alert('No se pudo guardar: puede que el teléfono no tenga espacio. Tus cambios siguen aquí.');
    return false;
  }
  pendientes = {};
  if (REGLAS.some(k => cfg[k] !== previa[k])) reglasCambiaron = true;
  previa = structuredClone(cfg);
  $('pieGuardar').classList.add('guardado');
  pintarAjustes();
  setTimeout(() => { $('pieGuardar').classList.remove('guardado'); pintarPie(); }, 1800);
  return true;
}

async function descartarCambios() {
  const imagenes = Object.keys(pendientes);
  pendientes = {};
  Object.assign(cfg, structuredClone(previa));
  document.activeElement?.blur();
  aplicar();
  pintarAjustes();
  $('nitido').imagen = null;
  pintarCaptura();
  pintarFondo();
  await Promise.all(imagenes.map(cargarImg));
}

// Con cambios a medias no se sale sin preguntar.
function cerrarAjustes() {
  if (cuantosCambios()) { $('confirmar').hidden = false; return; }
  document.activeElement?.blur();
  ajustes.hidden = true;
  if (reglasCambiaron) motor.nuevaRonda();
  // Si solo abre un codigo, tiene que caber en la casilla.
  const { unico } = motor.estado;
  if (unico) Object.entries(largoPara(cfg, unico)).forEach(([k, v]) => cambiar(k, v));
  mostrarBloqueo();
}
$('volver').addEventListener('click', cerrarAjustes);
$('actuar').addEventListener('click', cerrarAjustes);
$('guardarCambios').addEventListener('click', guardarCambios);
$('descartar').addEventListener('click', descartarCambios);
$('confGuardar').addEventListener('click', async () => { $('confirmar').hidden = true; if (await guardarCambios()) cerrarAjustes(); });
$('confDescartar').addEventListener('click', async () => { $('confirmar').hidden = true; await descartarCambios(); cerrarAjustes(); });
$('confSeguir').addEventListener('click', () => { $('confirmar').hidden = true; });

// Practica de vibracion
let secreto = '';
$('probarVibra').addEventListener('click', () => {
  $('practica').hidden = false;
  if (!navigator.vibrate) { $('p-s').textContent = 'Este dispositivo no permite vibrar desde el navegador.'; return; }
  if (!secreto) {
    secreto = String(Math.floor(Math.random() * 10000)).padStart(4, '0');
    $('p-r').value = '';
  }
  $('p-s').textContent = 'Toca Practicar otra vez para repetirlo.';
  vibrar(patronVibracion(secreto));
});
$('p-r').addEventListener('input', e => {
  if (e.target.value.length < 4 || !secreto) return;
  $('p-s').textContent = e.target.value === secreto ? 'Correcto. Toca Practicar para otro.' : `Era ${secreto}. Toca Practicar para otro.`;
  secreto = '';
});

// Marcar el icono de Notas sobre la captura
function pintarMarca() {
  $('marca').hidden = !cfg.notaIcono;
  if (cfg.notaIcono) { $('marca').style.left = cfg.notaIcono.x * 100 + '%'; $('marca').style.top = cfg.notaIcono.y * 100 + '%'; }
}
$('marcarIcono').addEventListener('click', () => {
  if (!imgs.inicio) { alert('Primero sube la captura de tu pantalla de inicio.'); return; }
  pintarMarca();
  marcar.hidden = false;
});
$('marcarImg').addEventListener('pointerdown', e => {
  const r = tel.getBoundingClientRect();
  cambiar('notaIcono', { x: (e.clientX - r.left) / r.width, y: (e.clientY - r.top) / r.height });
  pintarMarca();
});
$('marcarBorrar').addEventListener('click', () => { cambiar('notaIcono', null); marcar.hidden = true; });
$('marcarListo').addEventListener('click', () => { marcar.hidden = true; });

// ---------- Que no se escape del efecto ----------

document.addEventListener('contextmenu', e => { if (ajustes.hidden) e.preventDefault(); });

// El boton atras no debe cerrar la app. Chrome solo respeta entradas creadas tras un toque.
// Se guardan varias de reserva: asi varios "atras" seguidos tampoco sacan de la app.
const RESERVA = 8;
document.addEventListener('pointerup', () => {
  for (let n = (history.state ?? 0) + 1; n <= RESERVA; n++) history.pushState(n, '');
  mantenerEncendida();
  if (ajustes.hidden && !matchMedia('(display-mode: fullscreen), (display-mode: standalone)').matches && matchMedia('(pointer: coarse)').matches) {
    document.documentElement.requestFullscreen?.().catch(() => {});
  }
});
addEventListener('popstate', () => {
  if (!$('confirmar').hidden) $('confirmar').hidden = true;
  else if (!marcar.hidden) marcar.hidden = true;
  else if (!ajustes.hidden) cerrarAjustes();
  else if (!notaVista.hidden) notaVista.hidden = true;
  else volverAPortada();
});

let despierta = null;
async function mantenerEncendida() {
  if (despierta || document.hidden || !navigator.wakeLock) return;
  try {
    despierta = await navigator.wakeLock.request('screen');
    despierta.addEventListener('release', () => { despierta = null; });
  } catch { /* bateria baja: el telefono manda */ }
}
document.addEventListener('visibilitychange', () => { if (!document.hidden) mantenerEncendida(); });

// ---------- Arranque ----------

aplicar();
pintarAjustes();
mostrarBloqueo();
pintarFondo();
if (primeraVez) { guardar(); abrirAjustes(); }
await Promise.all([cargarImg('inicio'), cargarImg('fondo')]).catch(() => { $('aviso').hidden = false; });
navigator.storage?.persist?.();
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
document.documentElement.dataset.listo = 1;
