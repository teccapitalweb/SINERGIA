import test from 'node:test';
import assert from 'node:assert/strict';
import { REFERIDO } from '../componentes/cursos-individuales-config.js';
import { urlConContextoDemo } from '../componentes/enlaces-demo-pagina.js';

test('ir a la demo y volver conserva la campaña y el curso que recomendó el enlace', () => {
  const curso = new URL('https://sinergia.example/gerberas/?utm_source=facebook&utm_campaign=publico&fbclid=123');
  curso.searchParams.set(REFERIDO, 'habanero');
  const demo = urlConContextoDemo('/gerberas/herramienta/', curso);
  const vuelta = urlConContextoDemo('../#inscribete', demo);
  assert.equal(vuelta.pathname, '/gerberas/');
  assert.equal(vuelta.hash, '#inscribete');
  assert.deepEqual(Object.fromEntries(vuelta.searchParams), Object.fromEntries(curso.searchParams));
});

test('la navegación conserva solo el contexto de cursos y campañas en el mismo sitio', () => {
  const curso = new URL('https://sinergia.example/habanero/?utm_medium=cpc&t=token&inscribir=1');
  curso.searchParams.set(REFERIDO, 'curso-inexistente');
  const demo = urlConContextoDemo('/habanero/herramienta/', curso);
  assert.deepEqual(Object.fromEntries(demo.searchParams), { utm_medium: 'cpc' });
  assert.equal(urlConContextoDemo('https://external.example/', curso).search, '');
});
