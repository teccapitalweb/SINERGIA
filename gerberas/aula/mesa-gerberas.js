import { API_SINERGIA } from '../../componentes/cursos-individuales-config.js?v=2';

const curso = 'gerberas';
const claveSesion = 'sinergia_aula_token_' + curso;
const estado = document.getElementById('mesa-gerberas-estado');
const mensaje = document.getElementById('mesa-gerberas-mensaje');
const acceso = document.getElementById('mesa-gerberas-acceso');
const reintentar = document.getElementById('mesa-gerberas-reintentar');
const host = document.getElementById('mesa-gerberas-herramienta');
let peticion;
let desmontar;

function leerSesion() {
  try { return localStorage.getItem(claveSesion); }
  catch { return null; }
}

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
    // Este recurso comprueba el JWT del aula, el curso de la sesión y el acceso vigente.
    const respuesta = await fetch(API_SINERGIA + '/aula/gerberas/certificado', {
      headers: { Authorization: 'Bearer ' + token },
      cache: 'no-store',
      signal: solicitud.signal
    });
    if (solicitud !== peticion) return;
    if (respuesta.status === 401 || respuesta.status === 403) {
      mostrarEstado('Vuelve a entrar al aula con el correo de tu inscripción.', 'acceso');
      return;
    }
    if (!respuesta.ok) throw new Error('Acceso temporalmente no disponible');

    const datos = await respuesta.json();
    const email = typeof datos?.alumno?.email === 'string' ? datos.alumno.email.trim().toLowerCase() : '';
    if (datos?.ok !== true || !email) throw new Error('Respuesta de acceso incompleta');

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
  if (evento.key === claveSesion || evento.key === null) abrirMesa();
});
window.addEventListener('pageshow', evento => {
  if (evento.persisted) abrirMesa();
});
abrirMesa();
