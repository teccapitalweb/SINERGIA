import { REFERIDO, esCursoIndividual } from './cursos-individuales-config.js?v=1';

const attributionFields = [
  'utm_source', 'utm_medium', 'utm_campaign', 'utm_content', 'utm_term', 'utm_id',
  'ad_id', 'fbclid', 'gclid', 'ttclid', 'msclkid',
];

export function urlConContextoDemo(destino, origen) {
  const url = new URL(destino, origen);
  const actual = new URL(origen);
  if (url.origin !== actual.origin) return url;

  for (const key of attributionFields) {
    const value = actual.searchParams.get(key);
    if (value && !url.searchParams.has(key)) url.searchParams.set(key, value);
  }
  const referido = actual.searchParams.get(REFERIDO);
  if (esCursoIndividual(referido) && !url.searchParams.has(REFERIDO)) url.searchParams.set(REFERIDO, referido);
  return url;
}

if (typeof document !== 'undefined') {
  for (const enlace of document.querySelectorAll('a[data-sg-demo-contexto]')) {
    enlace.href = urlConContextoDemo(enlace.href, location.href).href;
  }
}
