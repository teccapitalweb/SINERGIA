const ENDPOINT = 'https://tec-capital-cursos.teccapitalweb.workers.dev/demo-events';
const CLAVE_VISITANTE = 'sinergia:estadisticas:demo-visitante';
const CURSOS = {
  biofertilizantes: 'biofertilizantes',
  'cana-de-azucar': 'cana',
  'soluciones-nutritivas': 'nutritivas'
};
const FUENTES = {
  fb: 'facebook', facebook: 'facebook', messenger: 'facebook',
  ig: 'instagram', instagram: 'instagram', google: 'google',
  whatsapp: 'whatsapp', bing: 'bing', tiktok: 'tiktok',
  youtube: 'youtube', email: 'email', newsletter: 'email'
};

function permiteMedicion() {
  const permiso = window.sinergiaCookies?.consentimiento?.();
  return permiso?.estadisticas === true && permiso.cursosIndividuales === true &&
    navigator.doNotTrack !== '1' && window.doNotTrack !== '1' && navigator.msDoNotTrack !== '1';
}

function canalDeLlegada() {
  const utm = new URLSearchParams(location.search).get('utm_source')?.trim().toLowerCase();
  if (Object.hasOwn(FUENTES, utm)) return FUENTES[utm];
  if (!document.referrer) return 'direct';
  try {
    const origen = new URL(document.referrer);
    if (origen.host === location.host) return 'internal';
    const nombre = origen.hostname.match(/(?:^|\.)(facebook|instagram|google|whatsapp|bing|tiktok|youtube)\./i)?.[1];
    if (nombre) return FUENTES[nombre.toLowerCase()];
    if (origen.hostname === 'youtu.be') return 'youtube';
    if (origen.hostname === 'wa.me') return 'whatsapp';
    return 'referral';
  } catch {
    return 'unknown';
  }
}

function visitanteAnonimo() {
  const nuevo = globalThis.crypto?.randomUUID?.();
  try {
    const anterior = localStorage.getItem(CLAVE_VISITANTE);
    if (/^[\da-f]{8}-[\da-f]{4}-4[\da-f]{3}-[89ab][\da-f]{3}-[\da-f]{12}$/i.test(anterior)) return anterior;
    if (nuevo) localStorage.setItem(CLAVE_VISITANTE, nuevo);
  } catch {}
  return nuevo;
}

export function medirDemoAgricola(slug, duracion) {
  const course = Object.hasOwn(CURSOS, slug) ? CURSOS[slug] : null;
  let visitante;
  let sesion;

  function milisegundos() {
    const tramoVisible = sesion.desde === null ? 0 : Math.min(performance.now(), sesion.hasta) - sesion.desde;
    return Math.round(Math.min(duracion, sesion.acumulado + tramoVisible));
  }

  async function enviar(event) {
    if (!sesion || !permiteMedicion()) return;
    const body = JSON.stringify({ course, session: sesion.id, visitor: visitante, event, source: sesion.canal, elapsed: milisegundos() });
    try {
      await fetch(ENDPOINT, { method: 'POST', credentials: 'omit', referrerPolicy: 'no-referrer', keepalive: true,
        headers: { 'Content-Type': 'text/plain;charset=UTF-8' }, body });
    } catch {}
  }

  function pausar() {
    if (!sesion) return;
    sesion.acumulado = milisegundos();
    sesion.desde = null;
  }

  function cambiarConsentimiento() {
    if (permiteMedicion()) return;
    sesion = visitante = null;
    try { localStorage.removeItem(CLAVE_VISITANTE); } catch {}
  }

  window.addEventListener('sinergia:cookies', cambiarConsentimiento);
  window.addEventListener('storage', evento => {
    if (evento.key === 'sinergia_cookies' || evento.key === null) cambiarConsentimiento();
  });
  cambiarConsentimiento();

  return {
    abrir() {
      if (sesion || !course || !permiteMedicion()) return;
      const id = globalThis.crypto?.randomUUID?.();
      if (!id) return;
      visitante ||= visitanteAnonimo();
      if (!visitante) return;
      sesion = { id, canal: canalDeLlegada(), usado: false, desde: null, hasta: null, acumulado: 0 };
      enviar('open');
    },
    reanudar(vence) {
      if (!sesion || sesion.desde !== null || document.visibilityState === 'hidden') return;
      const restante = vence - Date.now();
      if (restante <= 0) return;
      sesion.desde = performance.now();
      sesion.hasta = sesion.desde + restante;
    },
    pausar,
    usar() {
      if (!sesion || sesion.usado || sesion.desde === null || performance.now() >= sesion.hasta) return;
      sesion.usado = true;
      enviar('use');
    },
    cerrar(vencio) {
      if (!sesion) return;
      enviar(vencio && sesion.desde !== null ? 'finish' : 'leave');
      sesion = null;
    }
  };
}
