/** Crea un elemento. El texto siempre entra como texto, nunca como HTML. */
export function h(etiqueta, atributos = {}, ...hijos) {
  const el = document.createElement(etiqueta);
  for (const [nombre, valor] of Object.entries(atributos)) {
    if (valor === null || valor === undefined || valor === false) continue;
    if (nombre.startsWith('on')) el.addEventListener(nombre.slice(2), valor);
    else if (nombre === 'estilo') for (const [p, v] of Object.entries(valor)) el.style.setProperty(p, v);
    else el.setAttribute(nombre, valor === true ? '' : valor);
  }
  el.append(...hijos.flat(Infinity).filter((x) => x !== null && x !== undefined && x !== false));
  return el;
}

export function avisar(texto, { accion, alPulsar, error = false } = {}) {
  const quitar = () => aviso.remove();
  const aviso = h('div', { class: `aviso${error ? ' aviso-error' : ''}` },
    h('span', {}, texto),
    accion && h('button', { type: 'button', onclick: () => { quitar(); alPulsar(); } }, accion),
    h('button', { type: 'button', 'aria-label': 'Cerrar aviso', onclick: quitar }, '×'));
  document.getElementById('avisos').replaceChildren(aviso);
  if (!error) setTimeout(quitar, accion ? 10_000 : 4_000);
}

let contador = 0;

/** Campo con etiqueta, ayuda opcional y control. */
export function campo(etiqueta, control, ayuda) {
  control.id ||= `campo-${++contador}`;
  if (ayuda) control.setAttribute('aria-describedby', `${control.id}-ayuda`);
  return h('div', { class: 'campo' },
    h('label', { for: control.id }, etiqueta),
    control,
    ayuda && h('p', { class: 'ayuda', id: `${control.id}-ayuda` }, ayuda));
}

/** Formulario en ventana. `guardar` puede lanzar un error: se muestra y la ventana sigue abierta. */
export function abrirFormulario({ titulo, campos, boton, guardar }) {
  const error = h('p', { class: 'error', role: 'alert' });
  const enviar = h('button', { class: 'principal', type: 'submit' }, boton);
  let ocupado = false;
  const formulario = h('form', {
    onsubmit: async (e) => {
      e.preventDefault();
      if (ocupado) return;
      ocupado = true;
      enviar.disabled = true;
      enviar.textContent = 'Guardando…';
      error.textContent = '';
      try {
        await guardar();
        ocupado = false;
        ventana.close();
      } catch (fallo) {
        error.textContent = fallo.message;
        if (fallo.codigo === 'SIN_SESION') window.dispatchEvent(new CustomEvent('sin-sesion', { detail: fallo }));
      } finally {
        ocupado = false;
        enviar.disabled = false;
        enviar.textContent = boton;
      }
    },
  },
  h('h2', { id: 'titulo-ventana' }, titulo), campos, error,
  h('div', { class: 'acciones' },
    h('button', { type: 'button', onclick: () => ventana.close() }, 'Cancelar'), enviar));
  const ventana = h('dialog', {
    'aria-labelledby': 'titulo-ventana',
    oncancel: (e) => { if (ocupado) e.preventDefault(); },
    onclose: () => ventana.remove(),
  }, formulario);
  document.body.append(ventana);
  ventana.showModal();
  formulario.querySelector('input, select')?.focus();
}

export function descargar(nombre, contenido, tipo) {
  const url = URL.createObjectURL(new Blob([contenido], { type: tipo }));
  h('a', { href: url, download: nombre }).click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
