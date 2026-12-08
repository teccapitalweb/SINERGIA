import { API_SINERGIA } from '../../componentes/cursos-individuales-config.js?v=2';

export const CLAVE_SESION = 'sinergia_aula_token_gerberas';

export function leerSesion() {
  try { return localStorage.getItem(CLAVE_SESION); }
  catch { return null; }
}

export async function verificarSesion(token, signal) {
  // La ruta comprueba el JWT, el curso de la sesión y la inscripción vigente.
  const respuesta = await fetch(API_SINERGIA + '/aula/gerberas/certificado', {
    headers: { Authorization: 'Bearer ' + token },
    cache: 'no-store',
    signal,
  });
  if (respuesta.status === 401 || respuesta.status === 403) return null;
  if (!respuesta.ok) throw new Error('Acceso temporalmente no disponible');
  const datos = await respuesta.json();
  const email = typeof datos?.alumno?.email === 'string' ? datos.alumno.email.trim().toLowerCase() : '';
  if (datos?.ok !== true || !email) throw new Error('Respuesta de acceso incompleta');
  return email;
}
