import { URL_AUTH, URL_DATOS } from './config.js';

export class ErrorApi extends Error {
  constructor(mensaje, { estado = 0, codigo = '' } = {}) {
    super(mensaje);
    this.estado = estado;
    this.codigo = codigo;
  }
}

async function pedir(url, opciones) {
  let respuesta;
  try {
    respuesta = await fetch(url, opciones);
  } catch {
    throw new ErrorApi('No hay conexión con el servidor. Comprueba tu internet y vuelve a intentarlo.');
  }
  const texto = await respuesta.text();
  let cuerpo = null;
  try {
    cuerpo = texto ? JSON.parse(texto) : null;
  } catch {
    // Un error de la pasarela puede no venir en JSON; basta con el código de estado.
  }
  return { ok: respuesta.ok, estado: respuesta.status, cuerpo };
}

// ---------- Sesión ----------

function pedirAuth(ruta, datos) {
  return pedir(URL_AUTH + ruta, {
    method: datos ? 'POST' : 'GET',
    credentials: 'include',
    headers: datos ? { 'Content-Type': 'application/json' } : {},
    body: datos ? JSON.stringify(datos) : undefined,
  });
}

let pase = null; // { valor, caduca }: solo en memoria, nunca en localStorage.
let pasePendiente = null;

export async function sesionActual() {
  const { ok, estado, cuerpo } = await pedirAuth('/get-session');
  if (!ok) throw new ErrorApi('No se ha podido comprobar tu sesión. Vuelve a intentarlo.', { estado });
  return cuerpo?.user ?? null;
}

export async function entrar(email, password) {
  const { ok, estado, cuerpo } = await pedirAuth('/sign-in/email', { email, password });
  if (ok) {
    pase = null;
    return cuerpo.user;
  }
  if (estado === 401) throw new ErrorApi('El correo o la contraseña no son correctos.', { estado });
  if (estado === 429) throw new ErrorApi('Demasiados intentos seguidos. Espera un minuto y vuelve a probar.', { estado });
  if (cuerpo?.code === 'INVALID_ORIGIN') {
    throw new ErrorApi('Esta dirección web no está autorizada para iniciar sesión.', { estado });
  }
  throw new ErrorApi('No se ha podido iniciar sesión. Vuelve a intentarlo.', { estado });
}

export async function salir() {
  const { ok, estado } = await pedirAuth('/sign-out', {});
  if (!ok) throw new ErrorApi('No se ha podido cerrar la sesión. Vuelve a intentarlo.', { estado });
  pase = null;
}

async function renovarPase() {
  const { ok, estado, cuerpo } = await pedirAuth('/token');
  if (!ok || !cuerpo?.token) {
    throw new ErrorApi(
      estado === 401 ? 'Tu sesión ha caducado. Vuelve a entrar.' : 'No se ha podido renovar tu sesión. Vuelve a intentarlo.',
      { estado, codigo: estado === 401 ? 'SIN_SESION' : '' },
    );
  }
  const carga = cuerpo.token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
  pase = { valor: cuerpo.token, caduca: JSON.parse(atob(carga)).exp * 1000 };
}

// El pase dura 15 minutos y solo se renueva al usarlo: una pestaña abierta sin uso no consume nada.
async function obtenerPase() {
  if (!pase || pase.caduca - Date.now() < 60_000) {
    pasePendiente ??= renovarPase().finally(() => { pasePendiente = null; });
    await pasePendiente;
  }
  return pase.valor;
}

// ---------- Datos ----------

async function pedirDatos(metodo, tabla, { filtros = {}, datos, prefer = 'return=representation' } = {}) {
  const url = `${URL_DATOS}/${tabla}?${new URLSearchParams(filtros)}`;
  const enviar = async () => pedir(url, {
    method: metodo,
    headers: {
      Authorization: `Bearer ${await obtenerPase()}`,
      ...(datos ? { 'Content-Type': 'application/json' } : {}),
      ...(metodo === 'GET' ? {} : { Prefer: prefer }),
    },
    body: datos ? JSON.stringify(datos) : undefined,
  });

  let r = await enviar();
  if (r.estado === 401) {
    pase = null;
    r = await enviar();
  }
  if (r.ok) return r.cuerpo ?? [];

  const codigo = r.cuerpo?.code ?? '';
  const mensajes = {
    23505: 'Ya existe un registro con ese nombre.',
    23514: 'Algún dato no es válido. Revísalo y vuelve a guardar.',
    23503: 'Ese registro ya no existe. Actualiza los datos y vuelve a intentarlo.',
    42501: 'No tienes permiso para hacer este cambio.',
  };
  throw new ErrorApi(mensajes[codigo] ?? `No se ha podido completar la operación (error ${codigo || r.estado}). Vuelve a intentarlo.`, {
    estado: r.estado,
    codigo: r.estado === 401 ? 'SIN_SESION' : codigo,
  });
}

export const leer = (tabla, filtros) => pedirDatos('GET', tabla, { filtros });

export async function crear(tabla, datos) {
  const [fila] = await pedirDatos('POST', tabla, { datos });
  return fila;
}

export async function cambiar(tabla, id, datos) {
  const [fila] = await pedirDatos('PATCH', tabla, { filtros: { id: `eq.${id}` }, datos });
  // Con RLS, cambiar algo que ya no existe o no es tuyo no da error: devuelve cero filas.
  if (!fila) throw new ErrorApi('Ese registro ya no existe o no tienes acceso. Actualiza los datos.');
  return fila;
}

export const borrar = (tabla, filtros) => pedirDatos('DELETE', tabla, { filtros, prefer: 'return=minimal' });
