// Funciones sin DOM ni red, para poder probarlas con `node --test`.

export const TIPOS_AUSENCIA = { vacaciones: 'Vacaciones', permiso: 'Permiso', ausencia: 'Ausencia' };

export const minutos = (hora) => {
  const [h, m] = hora.split(':').map(Number);
  return h * 60 + m;
};

/** Duración del turno sin el descanso. Si termina antes de empezar, acaba al día siguiente. */
export function minutosTrabajados(inicio, fin, descanso = 0) {
  return ((minutos(fin) - minutos(inicio) + 1440) % 1440) - descanso;
}

export function textoDuracion(min) {
  const h = Math.floor(min / 60);
  const m = min % 60;
  if (!h) return `${m} min`;
  return m ? `${h} h ${m} min` : `${h} h`;
}

/** Tramos del turno sobre una línea de 24 horas, en minutos. Uno de noche ocupa dos. */
export function tramos(inicio, fin) {
  const a = minutos(inicio);
  const b = minutos(fin);
  if (b > a) return [[a, b]];
  return b === 0 ? [[a, 1440]] : [[0, b], [a, 1440]];
}

export function franja(inicio) {
  const h = minutos(inicio) / 60;
  if (h >= 5 && h < 13) return 'manana';
  if (h >= 13 && h < 20) return 'tarde';
  return 'noche';
}

/** Fecha de hoy (AAAA-MM-DD) en la zona horaria del centro. */
export function hoyEn(zona, ahora = new Date()) {
  return new Intl.DateTimeFormat('en-CA', { timeZone: zona, year: 'numeric', month: '2-digit', day: '2-digit' }).format(ahora);
}

export function dias(inicio, fin) {
  return Math.round((Date.parse(fin) - Date.parse(inicio)) / 86_400_000) + 1;
}

export function textoFechas(inicio, fin) {
  const f = new Intl.DateTimeFormat('es-ES', { timeZone: 'UTC', day: 'numeric', month: 'short', year: 'numeric' });
  const a = f.format(new Date(inicio));
  return inicio === fin ? a : `${a} a ${f.format(new Date(fin))}`;
}

export function ausenciaSolapada(ausencias, nueva) {
  return ausencias.find((a) => a.id !== nueva.id && a.empleado_id === nueva.empleado_id
    && a.fecha_inicio <= nueva.fecha_fin && a.fecha_fin >= nueva.fecha_inicio);
}

export const normalizar = (texto) => texto.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().trim();

/** CSV para Excel en español: separado por punto y coma y con BOM para las tildes. */
export function csv(filas) {
  const celda = (valor) => {
    let t = typeof valor === 'number' ? String(valor).replace('.', ',') : String(valor ?? '');
    // Un texto que empieza así se ejecutaría como fórmula al abrirlo en Excel.
    if (typeof valor !== 'number' && /^[=+\-@\t\r]/.test(t)) t = `'${t}`;
    return /[;"\n\r]/.test(t) ? `"${t.replaceAll('"', '""')}"` : t;
  };
  return `\uFEFF${filas.map((f) => f.map(celda).join(';')).join('\r\n')}\r\n`;
}
