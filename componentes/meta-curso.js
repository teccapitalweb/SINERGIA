(function () {
  'use strict';

  const { pixel, curso, permiso, vista } = document.currentScript.dataset;
  const contenido = { content_ids: [curso], content_type: 'product' };
  const checkouts = new Set();
  let sdk;
  let autorizado = false;

  function tienePermiso() {
    return window.sinergiaCookies?.consentimiento()?.[permiso] === true;
  }

  function actualizarConsentimiento() {
    if (!sdk) return;
    const permitido = tienePermiso();
    if (permitido === autorizado) return;
    autorizado = permitido;
    window.fbq('consent', permitido ? 'grant' : 'revoke');
  }

  function cargarPixel() {
    if (sdk) return sdk;
    sdk = new Promise((resolve) => {
      if (!window.fbq) {
        const fbq = function () {
          if (fbq.callMethod) fbq.callMethod.apply(fbq, arguments);
          else fbq.queue.push(arguments);
        };
        window.fbq = fbq;
        if (!window._fbq) window._fbq = fbq;
        fbq.push = fbq;
        fbq.loaded = true;
        fbq.version = '2.0';
        fbq.queue = [];
        const script = document.createElement('script');
        script.async = true;
        script.src = 'https://connect.facebook.net/en_US/fbevents.js';
        script.onload = () => resolve(true);
        script.onerror = () => resolve(false);
        document.head.appendChild(script);
      } else resolve(true);
      window.fbq('consent', 'grant');
      window.fbq('set', 'autoConfig', false, pixel);
      window.fbq('init', pixel);
      autorizado = true;
    });
    return sdk;
  }

  function track(evento, detalles, opciones) {
    if (!tienePermiso()) return false;
    try {
      if (opciones) window.fbq('trackSingle', pixel, evento, detalles, opciones);
      else if (detalles) window.fbq('trackSingle', pixel, evento, detalles);
      else window.fbq('trackSingle', pixel, evento);
      return true;
    } catch {
      return false;
    }
  }

  function guardarConsentimiento() {
    if (vista === 'curso' && !sdk && tienePermiso()) {
      cargarPixel();
      track('PageView');
      track('ViewContent', contenido);
    } else actualizarConsentimiento();
  }

  function iniciarCheckout({ sessionId, monto }) {
    if (!sessionId || checkouts.has(sessionId) || !tienePermiso()) return;
    guardarConsentimiento();
    const detalles = { ...contenido, num_items: 1 };
    if (Number.isFinite(monto) && monto >= 0) Object.assign(detalles, { value: monto, currency: 'MXN' });
    if (track('InitiateCheckout', detalles)) checkouts.add(sessionId);
  }

  async function registrarCompra(compra) {
    if (!compra || !/^[0-9a-f]{64}$/.test(compra.id) || !Number.isFinite(compra.valor) ||
        compra.valor <= 0 || compra.moneda !== 'MXN' || !tienePermiso()) return;
    const clave = 'sinergia_meta_compra_' + compra.id;
    const enviar = async () => {
      try { if (localStorage.getItem(clave)) return; } catch { /* almacenamiento deshabilitado */ }
      if (!tienePermiso()) return;
      const cargado = await Promise.race([cargarPixel(), new Promise((resolve) => setTimeout(resolve, 800, false))]);
      if (!cargado || !track('Purchase', { ...contenido, value: compra.valor, currency: compra.moneda }, { eventID: compra.id })) return;
      try { localStorage.setItem(clave, '1'); } catch { /* Meta también recibe el ID de deduplicación */ }
    };
    try {
      if (navigator.locks) await navigator.locks.request(clave, enviar);
      else await enviar();
    } catch { /* No interrumpir la entrada al curso */ }
  }

  window.SinergiaMetaCurso = { tienePermiso, iniciarCheckout, registrarCompra };
  window.addEventListener('sinergia:cookies', guardarConsentimiento);
  window.addEventListener('storage', (event) => {
    if (event.key === 'sinergia_cookies') guardarConsentimiento();
  });
  guardarConsentimiento();
})();
