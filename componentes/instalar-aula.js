(() => {
  'use strict';

  const app = document.documentElement.dataset.aulaInstalable;
  if (!app) return;
  const registro = `sinergia-aula-${app}`;
  const intervalo = 3 * 24 * 60 * 60 * 1000;
  const modoApp = matchMedia('(display-mode: standalone)');
  const ios = /iPhone|iPad|iPod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const safari = /Safari\//.test(navigator.userAgent) && !/(CriOS|FxiOS|EdgiOS|OPiOS|GSA)\//.test(navigator.userAgent);
  const valores = new Map();
  let evento, aviso, cuenta, contexto, instalo, manualAbierto, registroIniciado;
  let yaInvito = false;
  let eligiendo = false;

  function leer(clave) {
    if (valores.has(clave)) return valores.get(clave);
    try { return localStorage.getItem(registro + '-' + clave); } catch (_) { return null; }
  }

  function guardar(clave, valor) {
    valores.set(clave, valor);
    try { localStorage.setItem(registro + '-' + clave, valor); } catch (_) { /* modo privado */ }
  }

  const enApp = () => modoApp.matches || navigator.standalone === true;
  const instalado = () => enApp() || instalo || leer('instalada') === '1';
  const puedeInvitar = () => (evento || ios && safari) && Date.now() - Number(leer('pospuesta') || 0) >= intervalo;

  function mostrarInstrucciones(contenedor) {
    const pasos = ios
      ? `${safari ? '' : 'Abre esta página en Safari. '}Toca <b>Compartir → Agregar a inicio</b>. Si aparece, activa <b>Abrir como app web</b> y confirma con <b>Agregar</b>.`
      : 'Abre el menú de tu navegador y busca <b>Instalar aplicación</b> o <b>Agregar a la pantalla de inicio</b>.';
    contenedor.innerHTML = `<div class="instalar-aula__pasos">${pasos}</div>`;
  }

  function posponer() {
    guardar('pospuesta', String(Date.now()));
    if (aviso?.isConnected) aviso.replaceChildren();
  }

  function marcarInstalada() {
    instalo = true;
    evento = null;
    guardar('instalada', '1');
    pintar();
  }

  async function instalar(contenedor, boton) {
    if (eligiendo || enApp()) return;
    if (!evento) return mostrarInstrucciones(contenedor);
    const solicitud = evento;
    evento = null;
    eligiendo = true;
    boton.disabled = true;
    try {
      // Debe llamarse durante el clic para que el navegador abra su confirmación.
      const resultado = await solicitud.prompt();
      const eleccion = resultado?.outcome ? resultado : await solicitud.userChoice;
      if (eleccion?.outcome === 'accepted') marcarInstalada();
      else posponer();
    } catch (_) {
      if (contenedor.isConnected) mostrarInstrucciones(contenedor);
    } finally {
      eligiendo = false;
      boton.disabled = false;
    }
  }

  function pintar() {
    if (instalado() && aviso?.isConnected) aviso.replaceChildren();
    if (cuenta?.isConnected && enApp()) {
      cuenta.innerHTML = '<p class="instalar-aula__instalada">Aula instalada</p>';
    } else if (cuenta?.isConnected && !cuenta.querySelector('button')) {
      cuenta.innerHTML = '<button class="instalar-aula__boton" type="button">Instalar el aula</button><div class="instalar-aula__ayuda" aria-live="polite"></div>';
      const boton = cuenta.querySelector('button');
      const ayuda = cuenta.querySelector('.instalar-aula__ayuda');
      if (manualAbierto) mostrarInstrucciones(ayuda);
      boton.onclick = () => {
        manualAbierto = !evento;
        instalar(ayuda, boton);
      };
    }
    if (instalado() || yaInvito || !aviso?.isConnected || !puedeInvitar()) return;
    yaInvito = true;
    aviso.innerHTML = `<section class="instalar-aula__tarjeta" aria-label="Instala tu aula">
      <div class="instalar-aula__contenido"><img src="/img/pwa-192.png" width="44" height="44" alt=""><div><h2>Instala tu aula</h2><p>Abre tu curso desde la pantalla de inicio.</p></div></div>
      <div class="instalar-aula__acciones"><button class="instalar-aula__boton" type="button" data-instalar>Instalar app</button><button class="instalar-aula__boton instalar-aula__boton--sec" type="button" data-posponer>Ahora no</button></div>
      <div class="instalar-aula__ayuda" aria-live="polite"></div>
    </section>`;
    const boton = aviso.querySelector('[data-instalar]');
    const despues = aviso.querySelector('[data-posponer]');
    const ayuda = aviso.querySelector('.instalar-aula__ayuda');
    boton.onclick = () => instalar(ayuda, boton);
    despues.onclick = () => { posponer(); cuenta?.querySelector('button')?.focus(); };
  }

  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    evento = e;
    if (!instalo && !enApp()) guardar('instalada', '0');
    pintar();
  });
  window.addEventListener('appinstalled', marcarInstalada);
  modoApp.addEventListener?.('change', pintar);

  window.instalacionAula = {
    mostrar({ invitacion = null, manual = null, curso = '' } = {}) {
      if (!registroIniciado && 'serviceWorker' in navigator) {
        registroIniciado = true;
        navigator.serviceWorker.register('./sw.js').catch(() => {});
      }
      if (contexto !== curso) manualAbierto = false;
      aviso = invitacion;
      cuenta = manual;
      contexto = curso;
      pintar();
    }
  };
})();
