import { CLAVE_SESION, leerSesion, verificarSesion } from './sesion-gerberas.js?v=1';

const curso = 'gerberas';
const estado = document.getElementById('mesa-gerberas-estado');
const mensaje = document.getElementById('mesa-gerberas-mensaje');
const acceso = document.getElementById('mesa-gerberas-acceso');
const reintentar = document.getElementById('mesa-gerberas-reintentar');
const host = document.getElementById('mesa-gerberas-herramienta');
let peticion;
let desmontar;

function mostrarEstado(texto, accion) {
  host.hidden = true;
  desmontar?.();
  desmontar = undefined;
  host.replaceChildren();
  mensaje.textContent = texto;
  acceso.hidden = accion !== 'acceso';
  reintentar.hidden = accion !== 'reintentar';
  estado.hidden = false;
}

async function abrirMesa() {
  peticion?.abort();
  peticion = undefined;
  const token = leerSesion();
  if (!token) {
    mostrarEstado('Entra con el correo que usaste para inscribirte a Gerberas.', 'acceso');
    return;
  }

  mostrarEstado('Verificando tu acceso al curso…');
  const solicitud = new AbortController();
  peticion = solicitud;
  const limite = setTimeout(() => solicitud.abort(), 10000);

  try {
    const email = await verificarSesion(token, solicitud.signal);
    if (solicitud !== peticion) return;
    if (!email) {
      mostrarEstado('Vuelve a entrar al aula con el correo de tu inscripción.', 'acceso');
      return;
    }

    // Mismo identificador estable de la sesión del aula, sin guardar el correo en la bitácora.
    const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(email));
    const cuenta = 'aula-' + Array.from(new Uint8Array(hash), b => b.toString(16).padStart(2, '0')).join('');
    const { montarHerramienta } = await import('../../componentes/herramientas-agricolas.js?v=2');
    if (solicitud !== peticion) return;
    if (solicitud.signal.aborted) throw new Error('La verificación tardó demasiado');
    if (leerSesion() !== token) {
      mostrarEstado('Vuelve a entrar al aula con el correo de tu inscripción.', 'acceso');
      return;
    }

    desmontar = montarHerramienta(host, { slug: curso, cuenta });
    host.hidden = false;
    estado.hidden = true;
  } catch {
    if (solicitud !== peticion) return;
    mostrarEstado('No pudimos abrir la herramienta. Revisa tu conexión e inténtalo de nuevo.', 'reintentar');
  } finally {
    clearTimeout(limite);
  }
}

reintentar.addEventListener('click', abrirMesa);
window.addEventListener('storage', evento => {
  if (evento.key === CLAVE_SESION || evento.key === null) abrirMesa();
});
window.addEventListener('pageshow', evento => {
  if (evento.persisted) abrirMesa();
});
abrirMesa();
