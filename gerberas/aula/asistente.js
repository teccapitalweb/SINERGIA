import { crearBrote } from '../../campus/brote.js?v=asistentes-1';
import { API_SINERGIA } from '../../componentes/cursos-individuales-config.js?v=2';
import { CLAVE_SESION, leerSesion, verificarSesion } from './sesion-gerberas.js?v=1';

const curso = { slug: 'gerberas', titulo: 'Cultivo y Manejo de Gerberas' };
const host = document.getElementById('gerberas-brote');
const estado = document.getElementById('gerberas-asistente-estado');
const accionAcceso = estado.querySelector('a');
const reintentar = estado.querySelector('button');
let peticion;
let sesionVerificada;

const brote = crearBrote(async (ruta, opciones) => {
  if (!sesionVerificada || sesionVerificada !== leerSesion()) {
    throw Object.assign(new Error('Sesión vencida'), { status: 401 });
  }
  const respuesta = await fetch(API_SINERGIA + ruta, {
    method: 'POST',
    headers: { Authorization: 'Bearer ' + sesionVerificada, 'Content-Type': 'application/json' },
    body: JSON.stringify(opciones.body),
    cache: 'no-store',
    signal: opciones.signal,
  });
  if (respuesta.status === 401 || respuesta.status === 403) {
    mostrarEstado('Vuelve a entrar al aula con el correo de tu inscripción.', 'acceso');
  }
  if (!respuesta.ok) throw Object.assign(new Error('Asistente no disponible'), { status: respuesta.status });
  return respuesta.json();
});

function mostrarEstado(mensaje, accion) {
  sesionVerificada = null;
  brote.cambiarCuenta(null);
  host.replaceChildren();
  host.hidden = true;
  estado.querySelector('p').textContent = mensaje;
  accionAcceso.hidden = accion !== 'acceso';
  reintentar.hidden = accion !== 'reintentar';
  estado.hidden = false;
}

async function abrirAsistente() {
  peticion?.abort();
  peticion = null;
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
    if (peticion !== solicitud) return;
    if (!email || leerSesion() !== token) {
      mostrarEstado('Vuelve a entrar al aula con el correo de tu inscripción.', 'acceso');
      return;
    }
    sesionVerificada = token;
    brote.cambiarCuenta(email);
    host.hidden = false;
    estado.hidden = true;
    brote.montar(host, curso);
  } catch {
    if (peticion !== solicitud) return;
    mostrarEstado('No pudimos abrir el asistente. Revisa tu conexión e inténtalo de nuevo.', 'reintentar');
  } finally {
    clearTimeout(limite);
  }
}

reintentar.addEventListener('click', abrirAsistente);
window.addEventListener('storage', evento => {
  if (evento.key === CLAVE_SESION || evento.key === null) abrirAsistente();
});
window.addEventListener('pageshow', evento => {
  if (evento.persisted) abrirAsistente();
});
abrirAsistente();
