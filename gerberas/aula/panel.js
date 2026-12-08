const dibujos = {
  inicio: '<path d="M3 10.5 12 3l9 7.5M5 9.5V21h14V9.5M10 21v-6h4v6"/>',
  curso: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="m10 9 5 3-5 3z"/>',
  herramienta: '<path d="M4 4v16h16M8 15l4-5 4 2 4-6m-3 0h3v3"/>',
  asistente: '<path d="M7 16.5 3 20V7a3 3 0 0 1 3-3h12a3 3 0 0 1 3 3v6.5a3 3 0 0 1-3 3zM8 10h8m-8 3h5"/>',
  cuenta: '<circle cx="12" cy="8" r="4"/><path d="M4 21c1.5-4 4.5-6 8-6s6.5 2 8 6"/>',
};
const pestanas = [
  { id: 'inicio', titulo: 'Inicio', href: 'index.html' },
  { id: 'curso', titulo: 'Curso', href: 'index.html#clases' },
  { id: 'herramienta', titulo: 'Herramienta', href: 'mesa-gerberas.html' },
  { id: 'asistente', titulo: 'Asistente', href: 'asistente.html' },
  { id: 'cuenta', titulo: 'Cuenta', href: 'cuenta.html' },
];
const secciones = [
  { id: 'clases', titulo: 'Clases', href: 'index.html#clases' },
  { id: 'materiales', titulo: 'Materiales', href: 'materiales.html' },
  { id: 'certificado', titulo: 'Certificado', href: 'certificado.html' },
];
const vista = document.body.dataset.gerberasPanel;
const inicio = document.querySelector('[data-gerberas-inicio]');
const clases = document.querySelector('[data-gerberas-clases]');
const encabezado = document.querySelector('.aula-header');
const logo = encabezado?.querySelector('.logo-text');
const nav = document.createElement('nav');
nav.className = 'gerberas-nav';
nav.setAttribute('aria-label', 'Aula de Gerberas');
nav.innerHTML = `
  <a href="index.html" class="gerberas-nav__marca">
    <span>Sinergia Agrícola</span><strong>Aula de Gerberas</strong>
  </a>
  <div class="gerberas-nav__enlaces">${pestanas.map(pestana => `
    <a href="${pestana.href}" data-pestana="${pestana.id}">
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7"
           stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${dibujos[pestana.id]}</svg>
      <span>${pestana.titulo}</span>
    </a>`).join('')}
  </div>
  <a class="gerberas-nav__salir" href="../">← Página del curso</a>`;

const subnav = document.createElement('nav');
subnav.className = 'gerberas-subnav';
subnav.setAttribute('aria-label', 'Contenido del curso');
subnav.innerHTML = secciones.map(seccion => `
  <a href="${seccion.href}" data-seccion="${seccion.id}">${seccion.titulo}</a>`).join('');

function seleccionar(elementos, clave, id) {
  for (const elemento of elementos) {
    if (elemento.dataset[clave] === id) elemento.setAttribute('aria-current', 'page');
    else elemento.removeAttribute('aria-current');
  }
}

function actualizar() {
  const enClases = vista === 'inicio' && location.hash === '#clases';
  const tab = enClases || secciones.some(seccion => seccion.id === vista) ? 'curso' : vista;
  seleccionar(nav.querySelectorAll('[data-pestana]'), 'pestana', tab);
  seleccionar(subnav.querySelectorAll('[data-seccion]'), 'seccion', enClases ? 'clases' : vista);
  subnav.hidden = tab !== 'curso';
  if (inicio) inicio.hidden = enClases;
  if (clases) clases.hidden = !enClases;
}

if (logo) {
  logo.querySelector('strong').textContent = 'Cultivo y Manejo de Gerberas';
  logo.querySelector('span').textContent = 'Sinergia Agrícola · Aula';
}
document.body.prepend(nav);
if (encabezado) encabezado.after(subnav);
else nav.after(subnav);
actualizar();
if (inicio) window.addEventListener('hashchange', () => {
  actualizar();
  if (location.hash === '#clases') {
    clases.querySelector('h1').focus({ preventScroll: true });
    window.scrollTo({ top: 0, behavior: 'instant' });
  }
});
