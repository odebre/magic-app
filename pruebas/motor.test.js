import test from 'node:test';
import assert from 'node:assert/strict';
import { crearMotor, largos, largoPara, CFG_INICIAL, MAX_LISTA, interpretar, patronVibracion, rellenar, signo } from '../bloqueo/motor.js';

function armar(cfg = {}) {
  let t = 0;
  const aperturas = [];
  const m = crearMotor({ ...CFG_INICIAL, ...cfg }, { ahora: () => t, alAbrir: a => aperturas.push(a) });
  return { m, aperturas, pasar: s => { t += s * 1000; m.pulso(); } };
}

test('manual: nada abre hasta tocar el boton secreto', () => {
  const { m, aperturas } = armar();
  assert.equal(m.enviar('1111'), false);
  assert.equal(m.enviar('2222'), false);
  assert.equal(m.alternar(), true);
  assert.equal(m.enviar('3333'), true);
  assert.deepEqual(aperturas, [{ metodo: 'codigo', codigo: '3333' }]);
  assert.deepEqual(m.estado.lista, ['3333', '2222', '1111']);
});

test('manual: el segundo toque cancela', () => {
  const { m } = armar();
  m.alternar();
  assert.equal(m.alternar(), false);
  assert.equal(m.enviar('3333'), false);
});

test('un codigo que ya fallo no abre aunque este listo, y sigue listo', () => {
  const { m } = armar();
  m.enviar('2524');
  m.alternar();
  assert.equal(m.enviar('2524'), false);
  assert.equal(m.enviar('9876'), true);
});

test('un codigo fallido se recuerda aunque ya no quepa en la lista', () => {
  const { m } = armar();
  for (let i = 0; i < MAX_LISTA + 5; i++) m.enviar(String(1000 + i));
  assert.equal(m.estado.lista.length, MAX_LISTA);
  assert.ok(!m.estado.lista.includes('1001'));
  m.alternar();
  assert.equal(m.enviar('1001'), false);
});

test('tiempo: no cuenta antes de empezar, cada tecla reinicia, y en cero queda listo', () => {
  const { m, pasar } = armar({ modo: 'tiempo', segundos: 10 });
  pasar(60);
  assert.equal(m.estado.armado, false);
  m.tecla(); pasar(9); m.tecla(); pasar(9);
  assert.equal(m.enviar('1111'), false);
  pasar(9.9);
  assert.equal(m.estado.armado, false);
  pasar(0.1);
  assert.equal(m.estado.armado, true);
  m.tecla(); m.tecla();
  assert.equal(m.enviar('2222'), true);
});

test('intento: abre exactamente en el numero pedido', () => {
  const { m } = armar({ modo: 'intento', intento: 3 });
  assert.deepEqual(['1111', '2222', '3333'].map(c => m.enviar(c)), [false, false, true]);
  assert.equal(armar({ modo: 'intento', intento: 1 }).m.enviar('1111'), true);
});

test('codigo obligado: solo abre ese y el boton secreto no hace nada', () => {
  const { m } = armar({ modo: 'codigo', obligado: '4821' });
  assert.equal(m.alternar(), null);
  assert.equal(m.enviar('1111'), false);
  assert.equal(m.enviar('4821'), true);
});

test('codigo obligado vacio se comporta como manual', () => {
  const { m } = armar({ modo: 'codigo', obligado: '' });
  assert.equal(m.enviar('1111'), false);
  m.alternar();
  assert.equal(m.enviar('2222'), true);
});

test('primero: queda fijo aunque la lista se llene, y se borra con otra ronda', () => {
  const { m } = armar();
  assert.equal(m.estado.primero, null);
  for (let i = 0; i < MAX_LISTA + 5; i++) m.enviar(String(1000 + i));
  assert.equal(m.estado.primero, '1000');
  assert.equal(m.estado.lista.at(-1), '1000');
  assert.equal(m.estado.lista[0], '1019');
  m.nuevaRonda();
  m.enviar('5555');
  assert.equal(m.estado.primero, '5555');
});

test('abridor: el codigo que abrio, tambien tras rebloquear; o el obligado desde el inicio', () => {
  const { m } = armar();
  m.enviar('1111');
  assert.equal(m.estado.abridor, null);
  m.alternar(); m.enviar('4821');
  assert.equal(m.estado.abridor, '4821');
  m.rebloquear(); m.enviar('2222');
  assert.equal(m.estado.abridor, '4821');
  assert.equal(m.estado.primero, '1111');
  m.nuevaRonda();
  assert.equal(m.estado.abridor, null);
  assert.equal(armar({ modo: 'codigo', obligado: '7777' }).m.estado.abridor, '7777');
});

test('rebloquear: despues solo abre el mismo codigo, las veces que haga falta', () => {
  const { m } = armar();
  m.alternar(); m.enviar('9876'); m.rebloquear();
  assert.equal(m.enviar('1111'), false);
  assert.equal(m.alternar(), null);
  assert.equal(m.enviar('9876'), true);
  m.rebloquear();
  assert.equal(m.enviar('9876'), true);
  m.nuevaRonda();
  assert.equal(m.estado.unico, null);
  assert.deepEqual(m.estado.lista, []);
});

test('huella: falla sin preparar, los codigos nunca abren, y abre al estar listo', () => {
  const { m, aperturas } = armar({ metodo: 'huella' });
  assert.equal(m.huella(), false);
  m.alternar();
  assert.equal(m.enviar('1111'), false);
  assert.equal(m.huella(), true);
  assert.deepEqual(aperturas, [{ metodo: 'huella', codigo: null }]);
});

test('huella: no funciona con otro metodo', () => {
  const { m } = armar();
  m.alternar();
  assert.equal(m.huella(), false);
});

test('rostro manual: el boton inicia la cuenta y abre solo', () => {
  const { m, aperturas, pasar } = armar({ metodo: 'rostro', segundosRostro: 5 });
  m.alternar(); pasar(4);
  assert.equal(aperturas.length, 0);
  pasar(1);
  assert.equal(aperturas[0].metodo, 'rostro');
});

test('rostro manual: cancelar detiene la cuenta', () => {
  const { m, aperturas, pasar } = armar({ metodo: 'rostro', segundosRostro: 5 });
  m.alternar(); m.alternar(); pasar(20);
  assert.equal(aperturas.length, 0);
});

test('rostro con tiempo: queda listo, y el siguiente codigo fallido inicia la cuenta', () => {
  const { m, aperturas, pasar } = armar({ modo: 'tiempo', segundos: 10, metodo: 'rostro', segundosRostro: 5 });
  m.enviar('1111'); pasar(10); pasar(30);
  assert.equal(aperturas.length, 0);
  assert.equal(m.enviar('2222'), false);
  pasar(3); m.enviar('3333'); pasar(2);
  assert.equal(aperturas[0].metodo, 'rostro');
});

test('largo: 4 y 6 son exactos, libre usa el minimo', () => {
  assert.deepEqual(largos({ ...CFG_INICIAL }), { min: 4, max: 4 });
  assert.deepEqual(largos({ ...CFG_INICIAL, digitos: '6' }), { min: 6, max: 6 });
  assert.deepEqual(largos({ ...CFG_INICIAL, digitos: 'libre', minDigitos: 2 }), { min: 2, max: 16 });
});

test('largo: el unico codigo que abre siempre se puede teclear', () => {
  for (const digitos of ['4', '6', 'libre']) for (const codigo of ['7', '77', '4821', '12345', '150890', '15081990']) {
    const cfg = { ...CFG_INICIAL, digitos };
    Object.assign(cfg, largoPara(cfg, codigo));
    const { min, max } = largos(cfg);
    assert.ok(codigo.length >= min && codigo.length <= max, `${digitos} con ${codigo}`);
  }
  assert.deepEqual(largoPara({ ...CFG_INICIAL }, '4821'), {});
});

test('interpretar: fechas, signos y años', () => {
  assert.equal(interpretar('1508', 2026), '15 ago · Leo');
  assert.equal(interpretar('0815', 2026), '15 ago · Leo');
  assert.equal(interpretar('1990', 2026), 'año 1990 (36)');
  assert.equal(interpretar('2012', 2026), '20 dic · Sagitario / año 2012 (14)');
  assert.equal(interpretar('150890', 2026), '15 ago · Leo · ’90');
  assert.equal(interpretar('15081990', 2026), '15 ago · Leo · 1990');
  assert.equal(interpretar('15083990', 2026), '');
  assert.equal(interpretar('9999', 2026), '');
  assert.equal(interpretar('0000', 2026), '');
  assert.equal(interpretar('12345', 2026), '');
});

test('signo: limites de cada mes', () => {
  assert.equal(signo(19, 1), 'Capricornio');
  assert.equal(signo(20, 1), 'Acuario');
  assert.equal(signo(20, 3), 'Piscis');
  assert.equal(signo(21, 3), 'Aries');
  assert.equal(signo(21, 12), 'Sagitario');
  assert.equal(signo(22, 12), 'Capricornio');
});

test('vibracion: se puede decodificar y cabe en el limite de Chrome (99)', () => {
  const golpes = patronVibracion('7092').filter((_, i) => i % 2 === 0);
  assert.deepEqual(golpes, [420, 90, 90, 1000, 420, 90, 90, 90, 90, 90, 90]);
  assert.ok(patronVibracion('99999999').length <= 99);
});

test('rellenar la nota no interpreta caracteres especiales', () => {
  assert.equal(rellenar('{codigo}-{codigo} en {intentos}', { codigo: '$&12', intentos: 4 }), '$&12-$&12 en 4');
});
