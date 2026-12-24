import test from 'node:test';
import assert from 'node:assert/strict';
import {
  minutosTrabajados, textoDuracion, tramos, franja, hoyEn, dias, textoFechas, ausenciaSolapada, normalizar, csv,
} from '../js/utiles.js';

test('los turnos de noche cruzan la medianoche', () => {
  assert.equal(minutosTrabajados('07:00', '15:00', 30), 450);
  assert.equal(minutosTrabajados('23:00:00', '07:00:00', 30), 450);
  assert.deepEqual(tramos('23:00', '07:00'), [[0, 420], [1380, 1440]]);
  assert.deepEqual(tramos('16:00', '00:00'), [[960, 1440]]);
  assert.deepEqual(tramos('00:00', '08:00'), [[0, 480]]);
});

test('duraciones y franjas', () => {
  assert.equal(textoDuracion(450), '7 h 30 min');
  assert.equal(textoDuracion(480), '8 h');
  assert.equal(textoDuracion(45), '45 min');
  assert.deepEqual(['07:00', '15:00', '23:00', '00:00'].map(franja), ['manana', 'tarde', 'noche', 'noche']);
});

test('hoy depende de la zona horaria del centro', () => {
  const ahora = new Date('2026-12-24T23:30:00Z');
  assert.equal(hoyEn('Europe/Madrid', ahora), '2026-12-25');
  assert.equal(hoyEn('Atlantic/Canary', ahora), '2026-12-24');
});

test('las ausencias cuentan ambos extremos, también con cambio de hora', () => {
  assert.equal(dias('2027-01-11', '2027-01-11'), 1);
  assert.equal(dias('2027-03-27', '2027-03-29'), 3);
  assert.match(textoFechas('2027-01-11', '2027-01-17'), /^11 ene 2027 a 17 ene 2027$/);
});

test('detecta ausencias solapadas del mismo empleado', () => {
  const lista = [{ id: 1, empleado_id: 5, fecha_inicio: '2027-01-11', fecha_fin: '2027-01-17' }];
  const nueva = { empleado_id: 5, fecha_inicio: '2027-01-17', fecha_fin: '2027-01-20' };
  assert.equal(ausenciaSolapada(lista, nueva)?.id, 1);
  assert.equal(ausenciaSolapada(lista, { ...nueva, fecha_inicio: '2027-01-18' }), undefined);
  assert.equal(ausenciaSolapada(lista, { ...nueva, empleado_id: 6 }), undefined);
  assert.equal(ausenciaSolapada(lista, { ...nueva, id: 1 }), undefined);
});

test('normalizar ignora tildes y mayúsculas', () => {
  assert.equal(normalizar('  RECEPCIÓN '), 'recepcion');
});

test('el CSV se abre bien en Excel y no ejecuta fórmulas', () => {
  assert.equal(csv([['Nombre', 'Horas'], ['Ana; "B"', 37.5], ['=1+1', 40]]),
    '\uFEFFNombre;Horas\r\n"Ana; ""B""";37,5\r\n\'=1+1;40\r\n');
});
