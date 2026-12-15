import './enlaces-demo-pagina.js?v=1';

const duration = 3 * 60_000;
const slug = document.body.dataset.curso;
const key = 'sinergia:demo-herramienta:' + slug;
const loadState = document.querySelector('[data-demo-carga]');
const status = document.querySelector('[data-demo-estado]');
const retry = document.querySelector('[data-demo-reintentar]');
const content = document.querySelector('[data-demo-contenido]');
const timer = document.querySelector('[data-demo-tiempo]');
const enrollment = document.querySelector('[data-demo-inscripcion]');
const expired = document.querySelector('[data-demo-final]');
let deadline = 0;
let failures = 0;
let interval;
let unmount;

function readDeadline() {
  try {
    const saved = Number(localStorage.getItem(key));
    if (Number.isFinite(saved) && saved > 0) deadline = deadline ? Math.min(deadline, saved) : saved;
  } catch {
    // Some browser modes keep the trial only while this page is open.
  }
}

function finish() {
  if (!expired.hidden) return;
  clearInterval(interval);
  unmount?.();
  unmount = undefined;
  content.hidden = loadState.hidden = timer.hidden = enrollment.hidden = true;
  expired.hidden = false;
  expired.querySelector('h1').focus();
}

function tick() {
  const remaining = Math.ceil((deadline - Date.now()) / 1000);
  if (remaining <= 0) return finish();
  const minutes = Math.floor(remaining / 60);
  const seconds = String(remaining % 60).padStart(2, '0');
  timer.textContent = 'Demo · ' + minutes + ':' + seconds;
}

function startClock() {
  clearInterval(interval);
  interval = setInterval(tick, 1000);
  tick();
}

async function mount() {
  retry.hidden = true;
  status.textContent = 'Abriendo la herramienta…';
  readDeadline();
  if (deadline && deadline <= Date.now()) return finish();

  try {
    const url = new URL('./herramientas-agricolas.js?v=5', import.meta.url);
    if (failures) url.searchParams.set('reintento', String(failures));
    const { montarHerramienta } = await import(url.href);
    readDeadline();
    if (!expired.hidden || (deadline && deadline <= Date.now())) return finish();
    unmount = montarHerramienta(content, { slug, demo: true, tituloPrincipal: true });
  } catch {
    if (!expired.hidden) return;
    failures += 1;
    status.textContent = 'No pudimos abrir la herramienta. Revisa tu conexión y vuelve a intentar.';
    retry.hidden = false;
    return;
  }

  if (!deadline) {
    deadline = Date.now() + duration;
    try { localStorage.setItem(key, String(deadline)); } catch {}
  }

  loadState.hidden = true;
  content.hidden = timer.hidden = enrollment.hidden = false;
  startClock();
}

retry.addEventListener('click', mount);
window.addEventListener('storage', event => {
  if (event.key !== key && event.key !== null) return;
  readDeadline();
  if (deadline && deadline <= Date.now()) finish();
  else if (unmount) tick();
});
window.addEventListener('pagehide', () => clearInterval(interval));
window.addEventListener('pageshow', event => {
  if (!event.persisted || !unmount) return;
  readDeadline();
  startClock();
});
mount();
