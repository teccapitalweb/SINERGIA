// Recorrido de una visita a la página de un curso, para el panel de Tec Capital: de dónde llegó,
// cuánto tiempo estuvo a la vista cada sección, si reprodujo el video y si abrió el pago.
// Cada envío lleva los totales acumulados de la visita, así que un envío perdido no la descompone.
const ENDPOINT = 'https://tec-capital-cursos.teccapitalweb.workers.dev/visit-events';
// El mismo identificador anónimo que usa la medición de las herramientas de prueba.
const CLAVE_VISITANTE = 'sinergia:estadisticas:demo-visitante';
const CURSOS = {
  biofertilizantes: 'biofertilizantes',
  'cana-de-azucar': 'cana',
  'soluciones-nutritivas': 'nutritivas',
  gerberas: 'gerberas',
  habanero: 'habanero'
};
const FUENTES = {
  fb: 'facebook', facebook: 'facebook', messenger: 'facebook', meta: 'facebook',
  ig: 'instagram', instagram: 'instagram', google: 'google',
  whatsapp: 'whatsapp', bing: 'bing', tiktok: 'tiktok',
  youtube: 'youtube', email: 'email', newsletter: 'email'
};
const DISPOSITIVOS = { telefono: 'phone', computadora: 'desktop', tableta: 'tablet' };
const MEDIO_DE_ANUNCIO = /^(?:cpc|ppc|cpm|paid|paid[-_ ]?social|ads?|display|anuncios?)$/i;
const SECCIONES = [
  ['inicio', 'section.hero-nuevo, section.hero'],
  ['cifras', 'section.trusted, section.stats-section'],
  ['contenido', 'section.tabs-section, section.tabs-section-nueva, section.bio-fermento, section.cana-cultivo, section.sn-sprout-band, section.sg-course-intro'],
  ['herramienta', '#herramienta'],
  ['certificado', '#muestra-certificado'],
  ['testimonios', 'section.vt'],
  ['preguntas', 'section.faq-section'],
  ['contacto', 'section.contacto-section'],
  ['oferta', '#inscribete']
];
const UUID = /^[\da-f]{8}-[\da-f]{4}-4[\da-f]{3}-[89ab][\da-f]{3}-[\da-f]{12}$/i;
const VISITA_MAXIMA = 6 * 3600 * 1000;
const PAUSA_MAXIMA = 60 * 1000;
const ENTRE_ENVIOS = 5000;

// Canal de llegada y, cuando el enlace lo dice, el anuncio que trajo a la persona.
function llegada() {
  const consulta = new URLSearchParams(location.search);
  const dato = nombre => (consulta.get(nombre) || '').trim();
  const fuente = dato('utm_source').toLowerCase();
  let canal = 'direct';
  if (Object.hasOwn(FUENTES, fuente)) canal = FUENTES[fuente];
  else if (document.referrer) {
    try {
      const origen = new URL(document.referrer);
      const nombre = origen.hostname.match(/(?:^|\.)(facebook|instagram|google|whatsapp|bing|tiktok|youtube)\./i)?.[1];
      canal = origen.host === location.host ? 'internal' : nombre ? FUENTES[nombre.toLowerCase()] :
        origen.hostname === 'youtu.be' ? 'youtube' : origen.hostname === 'wa.me' ? 'whatsapp' : 'referral';
    } catch { canal = 'unknown'; }
  }
  // Las apps de Facebook e Instagram a veces ocultan de dónde viene el clic, pero dejan su marca en el enlace.
  if (canal === 'direct' && consulta.has('fbclid')) canal = 'facebook';
  const campana = dato('utm_campaign').slice(0, 80);
  const anuncio = MEDIO_DE_ANUNCIO.test(dato('utm_medium')) || ['gclid', 'ttclid', 'msclkid'].some(c => consulta.has(c)) ||
    (consulta.has('fbclid') && Boolean(campana || dato('utm_id') || dato('ad_id')));
  return { canal, anuncio, campana };
}

// La persona aceptó las estadísticas del curso frente al texto que explica el recorrido.
function aceptaRecorrido() {
  return window.sinergiaCookies?.consentimiento?.()?.avisoCursos >= 2;
}

function visitanteAnonimo() {
  const nuevo = globalThis.crypto?.randomUUID?.();
  try {
    const anterior = localStorage.getItem(CLAVE_VISITANTE);
    if (UUID.test(anterior)) return anterior;
    if (nuevo) localStorage.setItem(CLAVE_VISITANTE, nuevo);
  } catch {}
  return nuevo || null;
}

export function recorridoCurso(slug, dispositivo, video) {
  const course = Object.hasOwn(CURSOS, slug) ? CURSOS[slug] : null;
  const { canal, anuncio, campana } = llegada();
  const inicio = Date.now();
  const tiempos = {};
  const alturas = new Map();
  const nombres = new Map();
  let sesion = null, visitante = null, permitido = false;
  let estado = { enLanding: false, videoActivo: false, enPago: false };
  let marca = performance.now();
  let visible = 0, visto = 0, reproducciones = 0, primeraReproduccion = null, pagos = 0, primerPago = null;
  let sonidoContado = false, ultimoEnvio = -Infinity, ultimaFirma = '';

  const edad = () => Math.min(VISITA_MAXIMA, Math.max(0, Date.now() - inicio));

  function seccionALaVista() {
    let nombre = null, mayor = 0;
    for (const [elemento, alto] of alturas) if (alto > mayor) { mayor = alto; nombre = nombres.get(elemento); }
    return nombre;
  }

  // Reparte el tiempo transcurrido desde la última marca entre lo que estaba a la vista.
  function acreditar() {
    const ahora = performance.now();
    const tramo = ahora - marca;
    marca = ahora;
    // Un tramo muy largo es un equipo suspendido, no alguien mirando la página.
    if (!permitido || tramo <= 0 || tramo > PAUSA_MAXIMA) return;
    const seccion = estado.enPago ? 'pago' : estado.enLanding ? seccionALaVista() : null;
    if (estado.enPago || estado.enLanding) visible += tramo;
    if (seccion) tiempos[seccion] = (tiempos[seccion] || 0) + tramo;
    // El video arranca solo y sin sonido: cuenta como visto desde que la persona decide verlo.
    if (estado.videoActivo && sonidoContado) visto += tramo;
  }

  function enviar(urgente = false) {
    if (!course || !permitido || !sesion || !visitante || Date.now() - inicio > VISITA_MAXIMA) return;
    const ahora = performance.now();
    if (!urgente && ahora - ultimoEnvio < ENTRE_ENVIOS) return;
    const tope = valor => Math.min(VISITA_MAXIMA, Math.round(valor));
    const sections = {};
    for (const [nombre, ms] of Object.entries(tiempos)) if (ms >= 1000) sections[nombre] = tope(ms);
    const datos = {
      course, session: sesion, visitor: visitante, source: canal, paid: anuncio ? 1 : 0, campaign: campana,
      device: DISPOSITIVOS[dispositivo] || 'unknown', age: edad(), visible: tope(visible), sections,
      plays: Math.min(999, reproducciones), watched: tope(visto), playAt: primeraReproduccion,
      forms: Math.min(999, pagos), formAt: primerPago
    };
    // Sin cambios en los totales no hay nada nuevo que contar.
    const firma = JSON.stringify([Math.floor(visible / 1000), Math.floor(visto / 1000), reproducciones, pagos, Object.keys(sections).length]);
    if (firma === ultimaFirma) return;
    ultimaFirma = firma;
    ultimoEnvio = ahora;
    try {
      fetch(ENDPOINT, { method: 'POST', credentials: 'omit', referrerPolicy: 'no-referrer', keepalive: true,
        headers: { 'Content-Type': 'text/plain;charset=UTF-8' }, body: JSON.stringify(datos) }).catch(() => {});
    } catch {}
  }

  function contarReproduccion() {
    reproducciones++;
    primeraReproduccion ??= edad();
    enviar(true);
  }

  if ('IntersectionObserver' in window) {
    const observador = new IntersectionObserver(entradas => {
      acreditar();
      for (const entrada of entradas) alturas.set(entrada.target, entrada.isIntersecting ? entrada.intersectionRect.height : 0);
    }, { threshold: [0, .1, .25, .5, .75, 1] });
    for (const [nombre, selector] of SECCIONES) {
      for (const elemento of document.querySelectorAll(selector)) {
        nombres.set(elemento, nombre);
        // Medida de arranque: el observador avisa hasta que el navegador pinta y la visita ya está corriendo.
        const caja = elemento.getBoundingClientRect();
        alturas.set(elemento, Math.max(0, Math.min(caja.bottom, window.innerHeight) - Math.max(caja.top, 0)));
        observador.observe(elemento);
      }
    }
  }
  // Activar el sonido de un video que ya corría solo también es decidir verlo.
  video?.addEventListener('volumechange', () => {
    if (sonidoContado || video.muted || video.volume === 0 || video.paused || !permitido) return;
    sonidoContado = true;
    contarReproduccion();
  });
  setInterval(() => { acreditar(); enviar(); }, 15000);
  window.addEventListener('pagehide', () => { acreditar(); enviar(true); });

  return {
    // El pago lleva el identificador anónimo para que la compra encuentre las visitas de quien la hizo.
    datosCheckout() { return visitante ? { visitanteId: visitante } : {}; },
    sincronizar({ visitaId, enLanding, videoActivo, enPago }) {
      acreditar();
      permitido = Boolean(visitaId) && aceptaRecorrido();
      if (permitido && !sesion) {
        sesion = visitaId;
        visitante = visitanteAnonimo();
        marca = performance.now();
        // Una reproducción que ya estaba en curso al dar el permiso también cuenta.
        if (sonidoContado && !reproducciones) contarReproduccion();
      }
      estado = { enLanding, videoActivo, enPago };
      enviar(document.visibilityState === 'hidden' || ultimoEnvio === -Infinity);
    },
    reproduccion(manual) {
      sonidoContado = Boolean(manual) || (video ? !video.muted && video.volume > 0 : false);
      if (sonidoContado && permitido) contarReproduccion();
    },
    pago() {
      if (!permitido) return;
      pagos++;
      primerPago ??= edad();
      enviar(true);
    }
  };
}
