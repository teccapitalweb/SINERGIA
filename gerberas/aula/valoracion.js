import { API_SINERGIA } from '../../componentes/cursos-individuales-config.js?v=2';
import { CLAVE_SESION, leerSesion } from './sesion-gerberas.js?v=1';

const form = document.getElementById('valoracion-form');
const resumen = document.getElementById('valoracion-resumen');
const mensaje = document.getElementById('valoracion-mensaje');
const reintentar = document.getElementById('valoracion-reintentar');
const entrar = document.getElementById('valoracion-acceso');
const guardar = form.querySelector('button');
const formato = new Intl.NumberFormat('es-MX', { maximumFractionDigits: 1 });
let solicitud;

async function consultar(datos) {
  solicitud?.abort();
  const token = leerSesion();
  if (!datos) {
    form.reset();
    form.hidden = true;
    resumen.hidden = true;
  }
  entrar.hidden = true;
  reintentar.hidden = true;
  if (!token) {
    mensaje.textContent = 'Entra al aula para consultar tu valoración.';
    entrar.hidden = false;
    return;
  }

  const control = new AbortController();
  solicitud = control;
  const limite = setTimeout(() => control.abort(), 12000);
  guardar.disabled = true;
  mensaje.textContent = datos ? 'Guardando…' : 'Cargando tu valoración…';
  try {
    const headers = { Authorization: 'Bearer ' + token };
    if (datos) headers['Content-Type'] = 'application/json';
    const respuesta = await fetch(API_SINERGIA + '/aula/gerberas/calificacion', {
      method: datos ? 'POST' : 'GET',
      headers,
      body: datos ? JSON.stringify(datos) : undefined,
      cache: 'no-store',
      signal: control.signal
    });
    if (solicitud !== control || token !== leerSesion()) return;
    if (respuesta.status === 401 || respuesta.status === 403) {
      form.reset();
      form.hidden = true;
      resumen.hidden = true;
      mensaje.textContent = 'Vuelve a entrar con el correo de tu inscripción.';
      entrar.hidden = false;
      return;
    }
    const estado = await respuesta.json();
    if (solicitud !== control || token !== leerSesion()) return;
    if (!respuesta.ok || estado.ok !== true) throw new Error();
    const { mia, promedio, total } = estado.calificaciones;
    form.reset();
    if (mia) {
      form.elements.estrellas.value = String(mia.estrellas);
      form.elements.comentario.value = mia.comentario || '';
    }
    resumen.hidden = !total;
    resumen.textContent = total ? formato.format(promedio) + '/5 · ' + total + (total === 1 ? ' valoración' : ' valoraciones') : '';
    form.hidden = false;
    mensaje.textContent = datos ? 'Guardamos tu valoración.' : '';
  } catch {
    if (solicitud !== control || token !== leerSesion()) return;
    mensaje.textContent = datos ? 'No se pudo guardar la valoración. Puedes volver a intentarlo.' : 'No se pudo cargar tu valoración.';
    reintentar.hidden = Boolean(datos);
  } finally {
    clearTimeout(limite);
    if (solicitud === control) guardar.disabled = false;
  }
}

form.addEventListener('submit', evento => {
  evento.preventDefault();
  consultar({ estrellas: Number(form.elements.estrellas.value), comentario: form.elements.comentario.value.trim() });
});
reintentar.addEventListener('click', () => consultar());
window.addEventListener('storage', evento => {
  if (evento.key === CLAVE_SESION || evento.key === null) consultar();
});
window.addEventListener('pageshow', evento => {
  if (evento.persisted) consultar();
});
consultar();
