import { h, campo, abrirFormulario, avisar } from './dom.js';
import { crear, cambiar, borrar, ErrorApi } from './api.js';
import {
  TIPOS_AUSENCIA, minutosTrabajados, textoDuracion, tramos, franja, hoyEn, dias, textoFechas, ausenciaSolapada, normalizar,
} from './utiles.js';

// Cada sección recibe `ctx`: { datos, centro, vista, pintar }.
// `datos` son las tablas del centro abierto y `vista` recuerda filtros mientras no se cambia de centro.

const porNombre = (a, b) => a.nombre.localeCompare(b.nombre, 'es', { numeric: true });
const hora = (t) => t.slice(0, 5);
const plural = (n, uno, varios) => `${n} ${n === 1 ? uno : varios}`;

function reemplazar(lista, fila) {
  const i = lista.findIndex((x) => x.id === fila.id);
  if (i < 0) lista.push(fila);
  else lista[i] = fila;
}

function comprobarNombre(lista, nombre, id) {
  if (!nombre) throw new ErrorApi('Escribe un nombre.');
  const igual = lista.find((x) => x.id !== id && normalizar(x.nombre) === normalizar(nombre));
  if (igual) {
    throw new ErrorApi(igual.activo
      ? `Ya existe «${igual.nombre}».`
      : `«${igual.nombre}» está en archivados. Restáuralo en lugar de crearlo otra vez.`);
  }
}

async function archivar(ctx, tabla, fila, activo) {
  try {
    reemplazar(ctx.datos[tabla], await cambiar(tabla, fila.id, { activo }));
    ctx.pintar();
    avisar(`${fila.nombre}: ${activo ? 'restaurado' : 'archivado'}.`,
      activo ? {} : { accion: 'Deshacer', alPulsar: () => archivar(ctx, tabla, fila, true) });
  } catch (e) {
    ctx.fallo(e);
  }
}

const botonEditar = (fila, abrir) => h('button', {
  type: 'button', 'data-foco': `editar-${fila.id}`, 'aria-label': `Editar ${fila.nombre}`, onclick: abrir,
}, 'Editar');

const botonArchivar = (ctx, tabla, fila) => h('button', {
  type: 'button',
  'aria-label': `${fila.activo ? 'Archivar' : 'Restaurar'} ${fila.nombre}`,
  onclick: async (e) => {
    const boton = e.currentTarget;
    boton.disabled = true;
    await archivar(ctx, tabla, fila, !fila.activo);
    boton.disabled = false;
  },
}, fila.activo ? 'Archivar' : 'Restaurar');

function vacio(titulo, texto) {
  return h('div', { class: 'vacio' }, h('p', { class: 'vacio-titulo' }, titulo), h('p', {}, texto));
}

/** Lista de activos y, plegados debajo, los archivados. */
function conArchivados(ctx, lista, fila, siVacio) {
  const activos = lista.filter((x) => x.activo);
  const archivados = lista.filter((x) => !x.activo);
  return [
    activos.length ? h('ul', { class: 'lista' }, activos.map(fila)) : siVacio,
    archivados.length > 0 && h('details', {
      class: 'archivados', open: ctx.vista.archivados, ontoggle: (e) => { ctx.vista.archivados = e.currentTarget.open; },
    }, h('summary', {}, `Archivados (${archivados.length})`), h('ul', { class: 'lista' }, archivados.map(fila))),
  ];
}

// ---------- Empleados ----------

const puestosDe = (datos, empleado) => {
  const ids = new Set(datos.empleado_puestos.filter((x) => x.empleado_id === empleado.id).map((x) => x.puesto_id));
  return datos.puestos.filter((p) => ids.has(p.id)).sort(porNombre);
};

function editarEmpleado(ctx, empleado) {
  const { datos, centro } = ctx;
  const nombre = h('input', { type: 'text', required: true, maxlength: 120, autocomplete: 'off', value: empleado?.nombre ?? '' });
  const horas = h('input', { type: 'number', required: true, min: 0.5, max: 60, step: 'any', value: empleado?.horas_semana ?? 40 });
  const actuales = empleado ? puestosDe(datos, empleado).map((p) => p.id) : [];
  const casillas = datos.puestos.filter((p) => p.activo).sort(porNombre)
    .map((p) => h('input', { type: 'checkbox', value: p.id, checked: actuales.includes(p.id) }));
  let guardado = empleado; // Si falla al guardar los puestos, reintentar no crea el empleado dos veces.

  abrirFormulario({
    titulo: empleado ? 'Editar empleado' : 'Añadir empleado',
    boton: empleado ? 'Guardar cambios' : 'Añadir empleado',
    campos: [
      campo('Nombre', nombre),
      campo('Horas por semana', horas, 'Las de su contrato.'),
      h('fieldset', { class: 'campo' },
        h('legend', {}, 'Puestos que puede cubrir'),
        casillas.length
          ? h('div', { class: 'casillas' }, casillas.map((c) => h('label', {}, c, datos.puestos.find((p) => p.id === Number(c.value)).nombre)))
          : h('p', { class: 'ayuda' }, 'Todavía no hay puestos. Créalos en la sección Puestos.')),
    ],
    guardar: async () => {
      const fila = { nombre: nombre.value.trim(), horas_semana: Number(horas.value) };
      if (!fila.nombre) throw new ErrorApi('Escribe un nombre.');
      guardado = guardado
        ? await cambiar('empleados', guardado.id, fila)
        : await crear('empleados', { ...fila, centro_id: centro.id });
      reemplazar(datos.empleados, guardado);

      for (const c of casillas) {
        const puesto_id = Number(c.value);
        const tiene = datos.empleado_puestos.some((x) => x.empleado_id === guardado.id && x.puesto_id === puesto_id);
        if (c.checked && !tiene) {
          const nuevo = { empleado_id: guardado.id, puesto_id, centro_id: centro.id };
          try {
            await crear('empleado_puestos', nuevo);
          } catch (e) {
            if (e.codigo !== '23505') throw e; // Ya lo había añadido otra persona.
          }
          datos.empleado_puestos.push(nuevo);
        } else if (!c.checked && tiene) {
          await borrar('empleado_puestos', { empleado_id: `eq.${guardado.id}`, puesto_id: `eq.${puesto_id}` });
          datos.empleado_puestos = datos.empleado_puestos.filter((x) => x.empleado_id !== guardado.id || x.puesto_id !== puesto_id);
        }
      }
      ctx.pintar();
      avisar(empleado ? 'Cambios guardados.' : `${guardado.nombre}: añadido.`);
    },
  });
}

const empleados = {
  titulo: 'Empleados',
  boton: 'Añadir empleado',
  nuevo: (ctx) => editarEmpleado(ctx),
  contar: (d) => d.empleados.filter((e) => e.activo).length,
  pintar(ctx) {
    const { datos, vista, centro } = ctx;
    const hoy = hoyEn(centro.zona_horaria);
    const zona = h('div', {});
    const fila = (e) => {
      const puestos = puestosDe(datos, e).filter((p) => p.activo);
      const fuera = datos.ausencias.find((a) => a.empleado_id === e.id && a.fecha_inicio <= hoy && a.fecha_fin >= hoy);
      return h('li', { class: 'fila' },
        h('div', { class: 'dato-principal' }, h('strong', {}, e.nombre),
          h('span', { class: puestos.length ? 'suave' : 'pendiente' }, puestos.map((p) => p.nombre).join(', ') || 'Sin puesto asignado')),
        h('div', { class: 'dato' }, `${e.horas_semana.toLocaleString('es-ES')} h por semana`),
        h('div', { class: 'dato' }, fuera && h('span', { class: `tipo tipo-${fuera.tipo}` }, `${TIPOS_AUSENCIA[fuera.tipo]} hoy`)),
        h('div', { class: 'botones' }, e.activo && botonEditar(e, () => editarEmpleado(ctx, e)), botonArchivar(ctx, 'empleados', e)));
    };
    const pintarLista = () => {
      const busca = normalizar(vista.busca ?? '');
      const lista = [...datos.empleados].sort(porNombre)
        .filter((e) => normalizar([e.nombre, ...puestosDe(datos, e).map((p) => p.nombre)].join(' ')).includes(busca));
      zona.replaceChildren(...conArchivados(ctx, lista, fila, busca
        ? vacio('Nadie coincide con la búsqueda', 'Prueba con otro nombre o puesto.')
        : vacio('Aún no hay empleados en este centro', 'Añade el primero e indica qué puestos puede cubrir.')).filter(Boolean));
    };
    pintarLista();
    return [
      datos.empleados.length > 0 && h('input', {
        type: 'search', class: 'buscar', placeholder: 'Buscar por nombre o puesto', 'aria-label': 'Buscar empleados',
        value: vista.busca ?? '', oninput: (e) => { vista.busca = e.target.value; pintarLista(); },
      }),
      zona,
    ];
  },
  exportar: ({ datos }) => [
    ['Nombre', 'Horas por semana', 'Puestos', 'Estado'],
    ...[...datos.empleados].sort(porNombre).map((e) => [
      e.nombre, e.horas_semana, puestosDe(datos, e).map((p) => p.nombre).join(', '), e.activo ? 'Activo' : 'Archivado']),
  ],
};

// ---------- Puestos ----------

function editarPuesto(ctx, puesto) {
  const nombre = h('input', { type: 'text', required: true, maxlength: 80, autocomplete: 'off', value: puesto?.nombre ?? '' });
  abrirFormulario({
    titulo: puesto ? 'Editar puesto' : 'Añadir puesto',
    boton: puesto ? 'Guardar cambios' : 'Añadir puesto',
    campos: [campo('Nombre', nombre, 'Por ejemplo, Recepción.')],
    guardar: async () => {
      const fila = { nombre: nombre.value.trim() };
      comprobarNombre(ctx.datos.puestos, fila.nombre, puesto?.id);
      const guardado = puesto
        ? await cambiar('puestos', puesto.id, fila)
        : await crear('puestos', { ...fila, centro_id: ctx.centro.id });
      reemplazar(ctx.datos.puestos, guardado);
      ctx.pintar();
      avisar(puesto ? 'Cambios guardados.' : `${guardado.nombre}: añadido.`);
    },
  });
}

const puestos = {
  titulo: 'Puestos',
  boton: 'Añadir puesto',
  nuevo: (ctx) => editarPuesto(ctx),
  contar: (d) => d.puestos.filter((p) => p.activo).length,
  pintar(ctx) {
    const { datos } = ctx;
    const activos = new Set(datos.empleados.filter((e) => e.activo).map((e) => e.id));
    return conArchivados(ctx, [...datos.puestos].sort(porNombre), (p) => {
      const n = datos.empleado_puestos.filter((x) => x.puesto_id === p.id && activos.has(x.empleado_id)).length;
      return h('li', { class: 'fila' },
        h('div', { class: 'dato-principal' }, h('strong', {}, p.nombre)),
        h('div', { class: `dato${n ? '' : ' pendiente'}` }, n ? `${plural(n, 'empleado puede', 'empleados pueden')} cubrirlo` : 'Nadie puede cubrirlo'),
        h('div', { class: 'botones' }, p.activo && botonEditar(p, () => editarPuesto(ctx, p)), botonArchivar(ctx, 'puestos', p)));
    }, vacio('Aún no hay puestos en este centro', 'Crea los trabajos que hay que cubrir, como Recepción o Limpieza.'));
  },
  exportar: ({ datos }) => [
    ['Puesto', 'Estado'],
    ...[...datos.puestos].sort(porNombre).map((p) => [p.nombre, p.activo ? 'Activo' : 'Archivado']),
  ],
};

// ---------- Turnos ----------

function editarTurno(ctx, turno) {
  const nombre = h('input', { type: 'text', required: true, maxlength: 80, autocomplete: 'off', value: turno?.nombre ?? '' });
  const inicio = h('input', { type: 'time', required: true, value: turno ? hora(turno.hora_inicio) : '' });
  const fin = h('input', { type: 'time', required: true, value: turno ? hora(turno.hora_fin) : '' });
  const descanso = h('input', { type: 'number', required: true, min: 0, max: 240, step: 1, value: turno?.descanso_min ?? 0 });
  const resumen = h('p', { class: 'resumen', 'aria-live': 'polite' });
  const calcular = () => {
    if (!inicio.value || !fin.value || inicio.value === fin.value) return void (resumen.textContent = '');
    const min = minutosTrabajados(inicio.value, fin.value, Number(descanso.value));
    resumen.textContent = min > 0
      ? `${textoDuracion(min)} de trabajo${fin.value < inicio.value ? '. Termina al día siguiente.' : '.'}` : '';
  };
  for (const c of [inicio, fin, descanso]) c.addEventListener('input', calcular);
  calcular();

  abrirFormulario({
    titulo: turno ? 'Editar turno' : 'Añadir turno',
    boton: turno ? 'Guardar cambios' : 'Añadir turno',
    campos: [
      campo('Nombre', nombre),
      h('div', { class: 'pareja' }, campo('Empieza', inicio), campo('Termina', fin)),
      campo('Descanso (minutos)', descanso, 'Tiempo que no cuenta como trabajado.'),
      resumen,
    ],
    guardar: async () => {
      const fila = {
        nombre: nombre.value.trim(), hora_inicio: inicio.value, hora_fin: fin.value, descanso_min: Number(descanso.value),
      };
      comprobarNombre(ctx.datos.turnos, fila.nombre, turno?.id);
      if (fila.hora_inicio === fila.hora_fin) throw new ErrorApi('La hora de inicio y la de fin no pueden ser iguales.');
      if (minutosTrabajados(fila.hora_inicio, fila.hora_fin, fila.descanso_min) <= 0) {
        throw new ErrorApi('El descanso no puede durar tanto como el turno.');
      }
      const guardado = turno
        ? await cambiar('turnos', turno.id, fila)
        : await crear('turnos', { ...fila, centro_id: ctx.centro.id });
      reemplazar(ctx.datos.turnos, guardado);
      ctx.pintar();
      avisar(turno ? 'Cambios guardados.' : `${guardado.nombre}: añadido.`);
    },
  });
}

const porHora = (a, b) => a.hora_inicio.localeCompare(b.hora_inicio) || porNombre(a, b);

const turnos = {
  titulo: 'Turnos',
  boton: 'Añadir turno',
  nuevo: (ctx) => editarTurno(ctx),
  contar: (d) => d.turnos.filter((t) => t.activo).length,
  pintar(ctx) {
    const lista = [...ctx.datos.turnos].sort(porHora);
    const fila = (t) => h('li', { class: 'fila fila-turno' },
      h('div', { class: 'dato-principal' }, h('strong', {}, t.nombre),
        h('span', { class: 'suave' }, `${hora(t.hora_inicio)} a ${hora(t.hora_fin)}`)),
      h('div', { class: 'dia', 'aria-hidden': 'true' }, tramos(t.hora_inicio, t.hora_fin).map(([a, b]) => h('span', {
        class: `tramo ${franja(t.hora_inicio)}`, estilo: { left: `${a / 14.4}%`, width: `${(b - a) / 14.4}%` },
      }))),
      h('div', { class: 'dato' }, textoDuracion(minutosTrabajados(t.hora_inicio, t.hora_fin, t.descanso_min)),
        h('span', { class: 'suave' }, t.descanso_min ? `y ${t.descanso_min} min de descanso` : 'sin descanso')),
      h('div', { class: 'botones' }, t.activo && botonEditar(t, () => editarTurno(ctx, t)), botonArchivar(ctx, 'turnos', t)));
    return [
      lista.some((t) => t.activo) && h('div', { class: 'fila-turno escala', 'aria-hidden': 'true' },
        h('div', { class: 'horas' }, [0, 6, 12, 18, 24].map((x) => h('span', { estilo: { left: `${x / 0.24}%` } }, `${x} h`)))),
      ...conArchivados(ctx, lista, fila,
        vacio('Aún no hay turnos en este centro', 'Añade los horarios habituales, como Mañana de 7:00 a 15:00.')),
    ];
  },
  exportar: ({ datos }) => [
    ['Turno', 'Empieza', 'Termina', 'Descanso (min)', 'Horas trabajadas', 'Estado'],
    ...[...datos.turnos].sort(porHora).map((t) => [t.nombre, hora(t.hora_inicio), hora(t.hora_fin), t.descanso_min,
      Math.round(minutosTrabajados(t.hora_inicio, t.hora_fin, t.descanso_min) / 0.6) / 100, t.activo ? 'Activo' : 'Archivado']),
  ],
};

// ---------- Ausencias ----------

const nombreEmpleado = (datos, id) => datos.empleados.find((e) => e.id === id)?.nombre ?? 'Empleado';

function editarAusencia(ctx, ausencia) {
  const { datos } = ctx;
  const candidatos = datos.empleados.filter((e) => e.activo || e.id === ausencia?.empleado_id).sort(porNombre);
  if (!candidatos.length) return avisar('Primero añade algún empleado.', { error: true });
  const empleado = h('select', { required: true },
    h('option', { value: '' }, 'Elige un empleado'),
    candidatos.map((e) => h('option', { value: e.id, selected: e.id === ausencia?.empleado_id }, e.nombre)));
  const tipo = h('select', {}, Object.entries(TIPOS_AUSENCIA)
    .map(([v, t]) => h('option', { value: v, selected: v === ausencia?.tipo }, t)));
  const inicio = h('input', { type: 'date', required: true, value: ausencia?.fecha_inicio ?? '' });
  const fin = h('input', { type: 'date', required: true, value: ausencia?.fecha_fin ?? '' });
  const ajustar = () => { fin.min = inicio.value; if (!fin.value) fin.value = inicio.value; };
  inicio.addEventListener('change', ajustar);
  fin.min = inicio.value;

  abrirFormulario({
    titulo: ausencia ? 'Editar ausencia' : 'Añadir ausencia',
    boton: ausencia ? 'Guardar cambios' : 'Añadir ausencia',
    campos: [
      campo('Empleado', empleado),
      campo('Tipo', tipo, 'No hace falta ningún motivo: para el horario basta con saber que no está.'),
      h('div', { class: 'pareja' }, campo('Primer día', inicio), campo('Último día', fin)),
    ],
    guardar: async () => {
      const fila = {
        empleado_id: Number(empleado.value), tipo: tipo.value, fecha_inicio: inicio.value, fecha_fin: fin.value,
      };
      if (fila.fecha_fin < fila.fecha_inicio) throw new ErrorApi('El último día no puede ser anterior al primero.');
      const otra = ausenciaSolapada(datos.ausencias, { ...fila, id: ausencia?.id });
      if (otra) throw new ErrorApi(`Ya tiene una ausencia en esas fechas: ${textoFechas(otra.fecha_inicio, otra.fecha_fin)}.`);
      const guardada = ausencia
        ? await cambiar('ausencias', ausencia.id, fila)
        : await crear('ausencias', { ...fila, centro_id: ctx.centro.id });
      reemplazar(datos.ausencias, guardada);
      ctx.pintar();
      avisar(ausencia ? 'Cambios guardados.' : 'Ausencia añadida.');
    },
  });
}

async function borrarAusencia(ctx, a) {
  try {
    await borrar('ausencias', { id: `eq.${a.id}` });
    ctx.datos.ausencias = ctx.datos.ausencias.filter((x) => x.id !== a.id);
    ctx.pintar();
    avisar('Ausencia borrada.', {
      accion: 'Deshacer',
      alPulsar: async () => {
        try {
          const { centro_id, empleado_id, fecha_inicio, fecha_fin, tipo } = a;
          ctx.datos.ausencias.push(await crear('ausencias', { centro_id, empleado_id, fecha_inicio, fecha_fin, tipo }));
          ctx.pintar();
        } catch (e) {
          ctx.fallo(e);
        }
      },
    });
  } catch (e) {
    ctx.fallo(e);
  }
}

const porFecha = (a, b) => a.fecha_inicio.localeCompare(b.fecha_inicio);

const ausencias = {
  titulo: 'Ausencias',
  boton: 'Añadir ausencia',
  nuevo: (ctx) => editarAusencia(ctx),
  contar: (d, centro) => d.ausencias.filter((a) => a.fecha_fin >= hoyEn(centro.zona_horaria)).length,
  pintar(ctx) {
    const { datos, centro, vista } = ctx;
    const hoy = hoyEn(centro.zona_horaria);
    const fila = (a) => {
      const nombre = nombreEmpleado(datos, a.empleado_id);
      return h('li', { class: 'fila' },
        h('div', { class: 'dato-principal' }, h('strong', {}, nombre),
          h('span', { class: 'suave' }, `${textoFechas(a.fecha_inicio, a.fecha_fin)} (${plural(dias(a.fecha_inicio, a.fecha_fin), 'día', 'días')})`)),
        h('div', { class: 'dato' }, h('span', { class: `tipo tipo-${a.tipo}` }, TIPOS_AUSENCIA[a.tipo])),
        h('div', { class: 'botones' },
          botonEditar({ id: a.id, nombre: `la ausencia de ${nombre}` }, () => editarAusencia(ctx, a)),
          h('button', {
            type: 'button', 'aria-label': `Borrar la ausencia de ${nombre}`,
            onclick: async (e) => { const b = e.currentTarget; b.disabled = true; await borrarAusencia(ctx, a); b.disabled = false; },
          }, 'Borrar')));
    };
    const orden = [...datos.ausencias].sort(porFecha);
    const ahora = orden.filter((a) => a.fecha_inicio <= hoy && a.fecha_fin >= hoy);
    const proximas = orden.filter((a) => a.fecha_inicio > hoy);
    const pasadas = orden.filter((a) => a.fecha_fin < hoy).reverse();
    const grupo = (titulo, lista) => lista.length > 0 && [h('h2', {}, titulo), h('ul', { class: 'lista' }, lista.map(fila))];
    return [
      !ahora.length && !proximas.length && vacio('No hay ausencias previstas', 'Añade vacaciones y permisos para tenerlos en cuenta al hacer el horario.'),
      grupo('Fuera hoy', ahora),
      grupo('Próximas', proximas),
      pasadas.length > 0 && h('details', {
        class: 'archivados', open: vista.pasadas, ontoggle: (e) => { vista.pasadas = e.currentTarget.open; },
      }, h('summary', {}, `Pasadas (${pasadas.length})`), h('ul', { class: 'lista' }, pasadas.map(fila))),
    ];
  },
  exportar: ({ datos }) => [
    ['Empleado', 'Tipo', 'Primer día', 'Último día', 'Días'],
    ...[...datos.ausencias].sort(porFecha).map((a) => [
      nombreEmpleado(datos, a.empleado_id), TIPOS_AUSENCIA[a.tipo], a.fecha_inicio, a.fecha_fin, dias(a.fecha_inicio, a.fecha_fin)]),
  ],
};

export const SECCIONES = { empleados, puestos, turnos, ausencias };
