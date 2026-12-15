import { API_SINERGIA, mxn } from './cursos-individuales-config.js';

const headersJson = { 'Content-Type': 'application/json' };

function iniciarPagoCurso() {
  const overlay = document.getElementById('payOverlay');
  const { curso, enlacePago, whatsapp, pixelPago } = overlay.dataset;
  if (!curso) return;

  const endpoint = API_SINERGIA + '/stripe/' + curso + '/checkout-session';
  const cargar = document.getElementById('payLoading');
  const montar = document.getElementById('stripeCheckoutMount');
  const botonCerrar = document.getElementById('payClose');
  const precioNormal = overlay.querySelector('[data-precio-pago-normal]');
  const precioPromocion = overlay.querySelector('[data-precio-pago-oferta]');
  const aviso = document.createElement('div');
  aviso.className = 'sgi-pago-nota';
  aviso.setAttribute('role', 'status');
  aviso.hidden = true;
  cargar.before(aviso);

  let instancia, cargaStripe, intentoPago, consultarOferta, checkoutOriginal, ofertaAceptada, botonEntrada;
  let ofertaMostrada = false;
  const admiteOferta = typeof window.HTMLDialogElement?.prototype.showModal === 'function';

  function cargarStripe() {
    if (window.Stripe) return Promise.resolve();
    cargaStripe ||= new Promise((resolve, reject) => {
      const script = document.createElement('script');
      script.src = 'https://js.stripe.com/v3/';
      script.onload = resolve;
      script.onerror = () => {
        script.remove();
        reject(new Error('Stripe no pudo cargar.'));
      };
      document.head.append(script);
    }).catch(error => {
      cargaStripe = null;
      throw error;
    });
    return cargaStripe;
  }

  function cambiarEstadoOferta() {
    document.dispatchEvent(new Event('sinergia:cambio-oferta-salida'));
  }

  function sePuedeMostrar() {
    return !document.hidden && !overlay.classList.contains('open') && !document.querySelector('dialog[open]');
  }

  async function ofrecerDescuento(original) {
    if (!admiteOferta || ofertaMostrada || !sePuedeMostrar()) return;
    const consulta = new AbortController();
    consultarOferta?.abort();
    consultarOferta = consulta;
    overlay.dataset.ofertaPendiente = '';
    const limite = setTimeout(() => consulta.abort(), 8000);
    try {
      const respuesta = await fetch(endpoint + '/promocion-salida', {
        method: 'POST',
        headers: original.headers,
        body: JSON.stringify(original.reference),
        cache: 'no-store',
        signal: consulta.signal
      });
      if (!respuesta.ok) return;
      const precio = await respuesta.json();
      if (precio.disponible !== true || consulta.signal.aborted || !sePuedeMostrar()) return;
      const { createCheckoutExitOffer } = await import('./oferta-salida.js?v=1');
      if (consulta.signal.aborted || !sePuedeMostrar()) return;
      const dialogo = createCheckoutExitOffer({
        course: curso,
        onAccept(oferta) {
          ofertaAceptada = oferta;
          abrirPago(oferta);
        }
      });
      ofertaMostrada = Boolean(dialogo?.show({ ...precio, reference: original.reference }));
    } catch {
      // La cotización es opcional para el checkout habitual.
    } finally {
      clearTimeout(limite);
      if (consultarOferta === consulta) {
        consultarOferta = null;
        delete overlay.dataset.ofertaPendiente;
        cambiarEstadoOferta();
      }
    }
  }

  function cerrarPago(porUsuario = false) {
    const original = checkoutOriginal;
    checkoutOriginal = null;
    intentoPago?.abort();
    intentoPago = null;
    overlay.classList.remove('open');
    document.body.style.overflow = '';
    if (instancia) {
      try { instancia.destroy(); } catch {}
      instancia = null;
    }
    montar.replaceChildren();
    aviso.hidden = true;
    cargar.style.display = 'flex';
    if (porUsuario && original) ofrecerDescuento(original);
    window.SinergiaCurso?.cerrarPago();
    if (porUsuario) botonEntrada?.focus({ preventScroll: true });
  }

  function irAPagoHabitual() {
    cerrarPago();
    window.open(enlacePago || whatsapp, '_blank', 'noopener');
  }

  function errorOferta(oferta, vencida) {
    cargar.style.display = 'none';
    aviso.replaceChildren();
    aviso.hidden = false;
    const texto = document.createElement('p');
    texto.textContent = vencida
      ? 'La oferta ya no está disponible. Cierra el formulario para volver al curso.'
      : 'No pudimos confirmar el precio de la oferta. Puedes volver a intentar.';
    aviso.append(texto);
    if (!vencida) {
      const acciones = document.createElement('div');
      acciones.className = 'sgi-pago-acciones';
      const reintentar = document.createElement('button');
      reintentar.type = 'button';
      reintentar.textContent = 'Reintentar';
      reintentar.addEventListener('click', () => abrirPago(oferta));
      acciones.append(reintentar);
      aviso.append(acciones);
    }
  }

  async function abrirPago(oferta = null) {
    if (intentoPago || instancia) return;
    const controlador = new AbortController();
    intentoPago = controlador;
    consultarOferta?.abort();
    aviso.hidden = true;
    precioNormal.hidden = Boolean(oferta);
    precioPromocion.hidden = true;
    cargar.style.display = 'flex';
    if (!overlay.classList.contains('open')) {
      overlay.classList.add('open');
      document.body.style.overflow = 'hidden';
      window.SinergiaCurso?.abrirPago();
      botonCerrar.focus({ preventScroll: true });
    }

    let intento, limite;
    try {
      const stripeListo = cargarStripe();
      stripeListo.catch(() => {});
      intento = await window.SinergiaCurso?.datosPago();
      if (controlador.signal.aborted) return;
      limite = setTimeout(() => controlador.abort('timeout'), 25000);
      const [respuesta] = await Promise.all([
        fetch(endpoint, {
          method: 'POST',
          headers: intento?.headers || headersJson,
          body: JSON.stringify({ ...intento?.body, ...(oferta ? { promocionSalida: oferta.reference } : {}) }),
          signal: controlador.signal
        }),
        stripeListo
      ]);
      if (controlador.signal.aborted) return;
      if (oferta && respuesta.status === 409) {
        ofertaAceptada = null;
        errorOferta(oferta, true);
        return;
      }
      if (!respuesta.ok) throw new Error('No se pudo crear la sesión de pago.');
      const data = await respuesta.json();
      clearTimeout(limite);
      if (controlador.signal.aborted) return;
      if (!data.clientSecret || !data.publishableKey) throw new Error('Respuesta de pago incompleta.');
      if (oferta && (data.moneda !== 'MXN' || data.montoCentavos !== oferta.ofertaCentavos)) {
        errorOferta(oferta, false);
        return;
      }

      const checkout = await window.Stripe(data.publishableKey).initEmbeddedCheckout({ clientSecret: data.clientSecret });
      if (controlador.signal.aborted) {
        checkout.destroy();
        return;
      }
      try {
        checkout.mount('#stripeCheckoutMount');
      } catch (error) {
        checkout.destroy();
        throw error;
      }
      instancia = checkout;
      cargar.style.display = 'none';
      if (oferta) {
        precioPromocion.textContent = ' · ' + mxn(data.montoCentavos);
        precioPromocion.hidden = false;
      } else if (!data.oferta && !intento?.body?.promocionOrigen && data.sessionId && data.claveEntrada) {
        checkoutOriginal = {
          reference: { checkout: data.sessionId, claveEntrada: data.claveEntrada },
          headers: intento?.headers || headersJson
        };
      }
      window.SinergiaMetaCurso?.iniciarCheckout(data);
      window.SinergiaCurso?.montarPago(data, intento);
    } catch {
      if (intentoPago !== controlador) return;
      if (oferta) {
        errorOferta(oferta, false);
      } else if (window.SinergiaCurso?.errorPago(intento, () => abrirPago(), irAPagoHabitual)) {
        cargar.style.display = 'none';
      } else {
        irAPagoHabitual();
      }
    } finally {
      clearTimeout(limite);
      if (intentoPago === controlador) intentoPago = null;
    }
  }

  botonCerrar.addEventListener('click', () => cerrarPago(true));
  overlay.addEventListener('click', evento => {
    if (evento.target === overlay) cerrarPago(true);
  });
  document.addEventListener('keydown', evento => {
    if (evento.key === 'Escape' && overlay.classList.contains('open')) cerrarPago(true);
  });

  document.querySelectorAll('.js-buy, .gerberas-topbar__buy').forEach(boton => {
    boton.addEventListener('click', evento => {
      evento.preventDefault();
      if (overlay.classList.contains('open')) return;
      botonEntrada = boton;
      if (pixelPago === 'true' && typeof window.fbq === 'function') {
        window.fbq('track', 'InitiateCheckout', { value: window.Precios?.precio() || 550, currency: 'MXN' });
      }
      const oferta = Date.parse(ofertaAceptada?.venceEn) > Date.now() ? ofertaAceptada : null;
      abrirPago(oferta);
    });
  });
}

iniciarPagoCurso();
