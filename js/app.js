import { h, campo, avisar, descargar } from './dom.js';
import { sesionActual, entrar, salir, leer } from './api.js';
import { SECCIONES } from './secciones.js';
import { csv, hoyEn, normalizar } from './utiles.js';

const raiz = document.getElementById('app');
const TABLAS = ['empleados', 'puestos', 'empleado_puestos', 'turnos', 'ausencias'];
const CLAVE_CENTRO = 'horarios.centro';

let usuario = null;
let centros = [];
let ctx = null; // Centro abierto; null mientras carga.
let peticion = 0; // Descarta respuestas de un centro que ya no está abierto.

const seccionActual = () => {
  const nombre = location.hash.replace('#/', '');
  return Object.hasOwn(SECCIONES, nombre) ? nombre : 'empleados';
};

function fallo(error) {
  if (error.codigo === 'SIN_SESION') {
    document.querySelector('dialog')?.close();
    return pantallaEntrada(error.message);
  }
  avisar(error.message, { error: true });
}

// ---------- Pantallas sin sesión ----------

function pantallaMensaje(titulo, texto, ...acciones) {
  raiz.replaceChildren(h('main', { class: 'entrada' }, h('div', { class: 'entrada-caja' },
    h('h1', {}, titulo), h('p', {}, texto), h('div', { class: 'acciones-mensaje' }, acciones))));
}

function pantallaEntrada(mensaje = '') {
  usuario = null;
  ctx = null;
  peticion++;
  const correo = h('input', { type: 'email', required: true, autocomplete: 'username' });
  const clave = h('input', { type: 'password', required: true, autocomplete: 'current-password' });
  const error = h('p', { class: 'error', role: 'alert' }, mensaje);
  const boton = h('button', { class: 'principal', type: 'submit' }, 'Entrar');
  raiz.replaceChildren(h('main', { class: 'entrada' }, h('form', {
    class: 'entrada-caja',
    onsubmit: async (e) => {
      e.preventDefault();
      boton.disabled = true;
      boton.textContent = 'Entrando…';
      error.textContent = '';
      try {
        await entrar(correo.value.trim(), clave.value);
        // Algunos navegadores bloquean la cookie de sesión: se comprueba antes de seguir.
        usuario = await sesionActual();
        if (!usuario) {
          throw new Error('Tu navegador bloquea la sesión. Permite las cookies de otros sitios para esta web o prueba con Chrome, Edge o Firefox actualizados.');
        }
        await abrirAplicacion();
      } catch (e2) {
        error.textContent = e2.message;
      } finally {
        boton.disabled = false;
        boton.textContent = 'Entrar';
      }
    },
  },
  h('div', { class: 'marca-turnos', 'aria-hidden': 'true' }, h('span', { class: 'manana' }), h('span', { class: 'tarde' }), h('span', { class: 'noche' })),
  h('h1', {}, 'Generador de horarios'),
  h('p', {}, 'Entra con la cuenta de manager que te han dado.'),
  campo('Correo', correo), campo('Contraseña', clave), error, boton)));
  correo.focus();
}

async function cerrarSesion() {
  try {
    await salir();
    pantallaEntrada();
  } catch (e) {
    fallo(e);
  }
}

// ---------- Aplicación ----------

async function abrirAplicacion() {
  centros = await leer('centros', { select: '*', order: 'nombre' });
  if (!centros.length) {
    return pantallaMensaje('Tu cuenta no tiene ningún centro',
      `Has entrado como ${usuario.email}, pero nadie te ha asignado un centro todavía. Pide a quien administra la aplicación que lo haga.`,
      h('button', { type: 'button', onclick: cerrarSesion }, 'Salir'));
  }
  const ultimo = Number(localStorage.getItem(CLAVE_CENTRO));
  await abrirCentro(centros.find((c) => c.id === ultimo) ?? centros[0]);
}

async function abrirCentro(centro) {
  const esta = ++peticion;
  localStorage.setItem(CLAVE_CENTRO, centro.id);
  const vista = ctx?.centro.id === centro.id ? ctx.vista : {};
  ctx = null;
  pintarMarco(centro, h('p', { class: 'cargando', role: 'status' }, 'Cargando los datos del centro…'));
  try {
    const filas = await Promise.all(TABLAS.map((t) => leer(t, { select: '*', centro_id: `eq.${centro.id}` })));
    if (esta !== peticion) return;
    ctx = { centro, vista, datos: Object.fromEntries(TABLAS.map((t, i) => [t, filas[i]])), pintar, fallo };
    pintar();
  } catch (e) {
    if (esta !== peticion) return;
    if (e.codigo === 'SIN_SESION') return fallo(e);
    pintarMarco(centro, h('div', { class: 'vacio' }, h('p', { class: 'vacio-titulo' }, 'No se han podido cargar los datos'),
      h('p', {}, e.message), h('button', { type: 'button', onclick: () => abrirCentro(centro) }, 'Reintentar')));
  }
}

function pintar() {
  if (!ctx) return;
  const foco = document.activeElement?.closest('[data-foco]')?.dataset.foco;
  const seccion = SECCIONES[seccionActual()];
  pintarMarco(ctx.centro, [
    h('header', { class: 'cabecera' },
      h('h1', { tabindex: '-1' }, seccion.titulo),
      h('button', { type: 'button', 'data-foco': 'exportar', onclick: exportarSeccion }, 'Exportar a Excel'),
      h('button', { class: 'principal', type: 'button', 'data-foco': 'nuevo', onclick: () => seccion.nuevo(ctx) }, seccion.boton)),
    seccion.pintar(ctx),
  ]);
  if (foco) raiz.querySelector(`[data-foco="${foco}"]`)?.focus();
}

function pintarMarco(centro, contenido) {
  const actual = seccionActual();
  document.title = `${SECCIONES[actual].titulo}, ${centro.nombre}`;
  raiz.replaceChildren(h('div', { class: 'marco' },
    h('aside', { class: 'lateral' },
      centros.length > 1
        ? h('select', {
          class: 'centro', 'aria-label': 'Centro', 'data-foco': 'centro',
          onchange: (e) => abrirCentro(centros.find((c) => c.id === Number(e.target.value))),
        }, centros.map((c) => h('option', { value: c.id, selected: c.id === centro.id }, c.nombre)))
        : h('p', { class: 'centro' }, centro.nombre),
      h('nav', { 'aria-label': 'Secciones' }, Object.entries(SECCIONES).map(([id, s]) => h('a', {
        href: `#/${id}`, 'data-foco': `nav-${id}`, 'aria-current': id === actual ? 'page' : null,
      }, s.titulo, ctx && h('span', { class: 'cuenta' }, String(s.contar(ctx.datos, centro)))))),
      h('div', { class: 'cuenta-usuario' },
        h('p', {}, usuario.email),
        h('button', { type: 'button', onclick: () => abrirCentro(centro) }, 'Actualizar datos'),
        h('button', { type: 'button', disabled: !ctx, onclick: copiaCompleta }, 'Descargar copia'),
        h('button', { type: 'button', onclick: cerrarSesion }, 'Salir'))),
    h('main', { class: 'contenido' }, contenido)));
}

const nombreArchivo = (parte, extension) =>
  `${normalizar(`${ctx.centro.nombre} ${parte}`).replace(/[^a-z0-9]+/g, '-')}-${hoyEn(ctx.centro.zona_horaria)}.${extension}`;

function exportarSeccion() {
  const id = seccionActual();
  descargar(nombreArchivo(id, 'csv'), csv(SECCIONES[id].exportar(ctx)), 'text/csv;charset=utf-8');
}

function copiaCompleta() {
  const copia = { fecha: new Date().toISOString(), centro: ctx.centro, ...ctx.datos };
  descargar(nombreArchivo('copia', 'json'), JSON.stringify(copia, null, 2), 'application/json');
}

window.addEventListener('hashchange', () => {
  if (!ctx) return;
  pintar();
  raiz.querySelector('h1')?.focus();
});

window.addEventListener('sin-sesion', (e) => fallo(e.detail));

async function iniciar() {
  pantallaMensaje('Generador de horarios', 'Cargando…');
  try {
    usuario = await sesionActual();
    if (usuario) await abrirAplicacion();
    else pantallaEntrada();
  } catch (e) {
    if (e.codigo === 'SIN_SESION') return pantallaEntrada(e.message);
    pantallaMensaje('No se ha podido abrir la aplicación', e.message,
      h('button', { type: 'button', onclick: iniciar }, 'Reintentar'));
  }
}

iniciar();
