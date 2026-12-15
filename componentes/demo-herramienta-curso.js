import { medirDemoAgricola } from './medicion-demo-agricola.js?v=1';

const DURACION = 3 * 60 * 1000;

const tarjeta = document.querySelector('[data-sg-demo]');
const slug = document.body.dataset.cursoIndividual;
const abrir = tarjeta?.querySelector('[data-sg-demo-abrir]');
if (abrir && slug) prepararDemo();

function prepararDemo() {
  const dialogo = document.createElement('dialog');
  if (typeof dialogo.showModal !== 'function') return;

  dialogo.id = 'sg-demo-dialog';
  dialogo.className = 'sg-demo-dialog';
  dialogo.setAttribute('aria-label', tarjeta.querySelector('h2').textContent.trim());
  dialogo.innerHTML = `
    <header class="sg-demo-dialog__bar">
      <button type="button" class="sg-demo-dialog__close" data-sg-demo-volver autofocus><span aria-hidden="true">←</span> Volver al curso</button>
      <span class="sg-demo-dialog__time" role="timer" data-sg-demo-tiempo hidden></span>
      <a class="sg-demo-dialog__enroll sg-demo-dialog__enroll--bar" href="#inscribete" data-sg-demo-inscripcion hidden>Ver inscripción</a>
    </header>
    <div class="sg-demo-dialog__content" data-sg-demo-contenido></div>
    <div class="sg-demo-dialog__expired" data-sg-demo-final hidden>
      <h2 tabindex="-1">Tu prueba terminó</h2>
      <p>Usa la herramienta completa desde el aula del curso.</p>
      <a class="sg-demo-dialog__enroll" href="#inscribete">Ver inscripción</a>
    </div>`;
  document.body.append(dialogo);

  const volver = dialogo.querySelector('[data-sg-demo-volver]');
  const contenido = dialogo.querySelector('[data-sg-demo-contenido]');
  const tiempo = dialogo.querySelector('[data-sg-demo-tiempo]');
  const finDemo = dialogo.querySelector('[data-sg-demo-final]');
  const inscripcion = dialogo.querySelector('[data-sg-demo-inscripcion]');
  const clave = 'sinergia:demo-herramienta:' + slug;
  const medicion = medirDemoAgricola(slug, DURACION);
  let vence = 0;
  let intento = 0;
  let fallos = 0;
  let intervalo;
  let desmontar;

  function sincronizarVencimiento() {
    try {
      const guardado = Number(localStorage.getItem(clave));
      if (Number.isFinite(guardado) && guardado > 0) vence = vence ? Math.min(vence, guardado) : guardado;
    } catch {}
  }

  function detener() {
    clearInterval(intervalo);
    desmontar?.();
    desmontar = null;
    contenido.replaceChildren();
  }

  function terminar() {
    medicion.cerrar(true);
    detener();
    tiempo.hidden = inscripcion.hidden = true;
    contenido.hidden = true;
    finDemo.hidden = false;
    finDemo.querySelector('h2').focus();
  }

  function actualizarTiempo() {
    const restante = Math.ceil((vence - Date.now()) / 1000);
    if (restante <= 0) {
      terminar();
      return;
    }
    tiempo.textContent = 'Demo · ' + Math.floor(restante / 60) + ':' + String(restante % 60).padStart(2, '0');
  }

  function estado(mensaje) {
    const aviso = document.createElement('p');
    aviso.className = 'sg-demo-dialog__status';
    aviso.setAttribute('role', 'status');
    aviso.textContent = mensaje;
    contenido.replaceChildren(aviso);
  }

  async function cargar() {
    const actual = ++intento;
    estado('Cargando herramienta…');
    try {
      const ruta = new URL('./herramientas-agricolas.js?v=4', import.meta.url);
      if (fallos) ruta.searchParams.set('reintento', String(fallos));
      const { montarHerramienta } = await import(ruta.href);
      if (actual !== intento || !dialogo.open) return;
      sincronizarVencimiento();
      if (vence && vence <= Date.now()) {
        terminar();
        return;
      }
      contenido.replaceChildren();
      desmontar = montarHerramienta(contenido, { slug, demo: true });
    } catch {
      fallos += 1;
      if (actual !== intento || !dialogo.open) return;
      estado('No pudimos cargar la herramienta.');
      const reintentar = document.createElement('button');
      reintentar.type = 'button';
      reintentar.className = 'sg-demo-dialog__retry';
      reintentar.textContent = 'Reintentar';
      reintentar.addEventListener('click', cargar, { once: true });
      contenido.append(reintentar);
      return;
    }

    if (!vence) {
      vence = Date.now() + DURACION;
      try { localStorage.setItem(clave, String(vence)); } catch {}
    }
    medicion.reanudar(vence);
    tiempo.hidden = inscripcion.hidden = false;
    intervalo = setInterval(actualizarTiempo, 1000);
    actualizarTiempo();
  }

  abrir.addEventListener('click', () => {
    if (dialogo.open) return;
    detener();
    tiempo.hidden = inscripcion.hidden = true;
    contenido.hidden = false;
    finDemo.hidden = true;
    dialogo.showModal();
    dialogo.scrollTop = 0;
    sincronizarVencimiento();
    if (vence && vence <= Date.now()) terminar();
    else {
      medicion.abrir();
      cargar();
    }
  });
  contenido.addEventListener('input', evento => {
    if (evento.isTrusted && evento.target.matches('.sa__form input, .sa__form select')) medicion.usar();
  });
  contenido.addEventListener('click', evento => {
    if (evento.isTrusted && evento.target.closest('.sa__ejemplo, .sa__ver-resultados')) medicion.usar();
  });
  document.addEventListener('visibilitychange', () => {
    if (!dialogo.open || !desmontar) return;
    if (vence <= Date.now()) medicion.cerrar(true);
    else if (document.visibilityState === 'hidden') medicion.pausar();
    else medicion.reanudar(vence);
  });
  window.addEventListener('pagehide', () => medicion.cerrar(Boolean(vence && vence <= Date.now())));
  window.addEventListener('pageshow', evento => {
    if (!evento.persisted || !dialogo.open || (vence && vence <= Date.now())) return;
    medicion.abrir();
    if (desmontar) medicion.reanudar(vence);
  });
  volver.addEventListener('click', () => dialogo.close());
  for (const enlace of dialogo.querySelectorAll('a[href="#inscribete"]')) {
    enlace.addEventListener('click', event => {
      dialogo.close();
      if (location.hash !== '#inscribete') return;
      event.preventDefault();
      document.getElementById('inscribete')?.scrollIntoView({ block: 'start' });
    });
  }
  dialogo.addEventListener('close', () => {
    if (dialogo.open) return;
    medicion.cerrar(Boolean(vence && vence <= Date.now()));
    intento += 1;
    detener();
  });
  abrir.disabled = false;
}
