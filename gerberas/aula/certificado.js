const url = 'https://sinergia-webhook-production.up.railway.app/aula/gerberas/certificado';
const porId = (id) => document.getElementById(id);
const etiqueta = { pendiente: 'Solicitado', en_proceso: 'En proceso', emitido: 'Emitido', rechazado: 'Revisión' };

async function consultar(datos) {
  const token = localStorage.getItem('sinergia_aula_token_gerberas');
  const opciones = { headers: { Authorization: `Bearer ${token || ''}` }, cache: 'no-store' };
  if (datos) {
    opciones.method = 'POST';
    opciones.headers['Content-Type'] = 'application/json';
    opciones.body = JSON.stringify(datos);
  }
  const res = await fetch(url, opciones);
  const respuesta = await res.json();
  if (!res.ok || !respuesta.ok) {
    const error = new Error(respuesta.error || 'No pudimos consultar tu certificado.');
    error.status = res.status;
    throw error;
  }
  return respuesta;
}

function pintarEtiqueta(elemento, solicitud) {
  const estado = solicitud?.estado;
  elemento.textContent = 'Certificado · ' + (solicitud ? etiqueta[estado] || etiqueta.pendiente : 'Sin solicitar');
  elemento.classList.toggle('cert-aula__estado--emitido', estado === 'emitido');
  elemento.hidden = false;
}

const inicio = porId('cert-estado-inicio');
if (inicio) consultar().then(({ solicitudCertificado }) => pintarEtiqueta(inicio, solicitudCertificado)).catch(() => {});

const pagina = porId('certificado-aula');
if (pagina) {
  const form = pagina.querySelector('form');
  const tarjeta = porId('cert-formulario');
  const aviso = porId('cert-aviso');
  const texto = porId('cert-aviso-texto');
  const enlace = porId('cert-aviso-enlace');
  const reintentar = porId('cert-reintentar');
  const corregir = porId('cert-corregir');
  const cancelar = porId('cert-cancelar');
  const enviar = porId('cert-enviar');
  const errorForm = porId('cert-error');
  let datos;

  function avisar(titulo, detalle, destino, accion) {
    porId('cert-aviso-titulo').textContent = titulo;
    texto.textContent = detalle;
    enlace.hidden = !destino;
    if (destino) {
      enlace.href = destino;
      enlace.textContent = accion;
    }
    aviso.hidden = false;
  }

  function abrirFormulario() {
    const { alumno, solicitudCertificado: solicitud } = datos;
    for (const campo of ['nombreCompleto', 'whatsapp', 'estadoRep', 'ciudad', 'ocupacion', 'comentario']) {
      form.elements.namedItem(campo).value = solicitud?.[campo] || (campo === 'nombreCompleto' ? alumno.nombre : '');
    }
    form.querySelector('details').open = false;
    porId('cert-email').textContent = alumno.email;
    errorForm.hidden = true;
    cancelar.hidden = !solicitud;
    enviar.textContent = solicitud ? 'Guardar mis datos' : 'Solicitar mi certificado';
    aviso.hidden = true;
    tarjeta.hidden = false;
  }

  function pintar() {
    const { solicitudCertificado: solicitud, puedeSolicitar, clasesVistas, clasesTotal } = datos;
    pintarEtiqueta(porId('cert-estado'), solicitud);
    corregir.hidden = true;
    tarjeta.hidden = true;
    if (!solicitud) {
      if (puedeSolicitar) abrirFormulario();
      else avisar('Completa los módulos del curso', `Llevas ${clasesVistas} de ${clasesTotal} módulos. Al terminar podrás enviar tu solicitud.`, 'index.html', 'Volver al curso');
      return;
    }
    if (solicitud.estado === 'emitido') {
      const folio = solicitud.folio;
      avisar('Tu certificado está listo', folio ? `Folio ${folio}` : 'Consulta el correo de tu cuenta para la entrega.', folio ? '/validar-certificado.html?folio=' + encodeURIComponent(folio) : '', 'Verificar mi certificado');
      return;
    }
    if (solicitud.estado === 'en_proceso') {
      avisar('Tu certificado está en proceso', 'Te avisaremos por correo cuando esté emitido.');
      return;
    }
    if (solicitud.estado === 'rechazado') {
      avisar('Necesitamos revisar tus datos', solicitud.nota || 'Revisa tus datos y envía tu solicitud de nuevo.');
    } else {
      avisar('Recibimos tu solicitud', 'Te avisaremos por correo cuando esté emitido.');
    }
    corregir.hidden = !puedeSolicitar;
  }

  async function cargar() {
    porId('cert-cargando').hidden = false;
    aviso.hidden = true;
    reintentar.hidden = true;
    try {
      // Espera la sincronización de avances anteriores antes de consultar al servidor.
      await window.Progreso.init();
      datos = await consultar();
      pintar();
    } catch (error) {
      if (error.status === 401) avisar('Vuelve a entrar al aula', 'Usa el correo con el que compraste tu curso.', 'acceso.html', 'Entrar al aula');
      else if (error.status === 403) avisar('No pudimos verificar tu acceso', error.message, 'acceso.html', 'Entrar al aula');
      else {
        avisar('No pudimos consultar tu certificado', 'Intenta nuevamente en unos segundos.');
        reintentar.hidden = false;
      }
    } finally {
      porId('cert-cargando').hidden = true;
    }
  }

  reintentar.onclick = cargar;
  corregir.onclick = () => {
    abrirFormulario();
    form.elements.namedItem('nombreCompleto').focus();
  };
  cancelar.onclick = () => {
    pintar();
    corregir.focus();
  };
  form.onsubmit = async (event) => {
    event.preventDefault();
    errorForm.hidden = true;
    enviar.disabled = true;
    const accion = enviar.textContent;
    enviar.textContent = 'Enviando…';
    try {
      const respuesta = await consultar(Object.fromEntries(new FormData(form)));
      datos.solicitudCertificado = respuesta.solicitudCertificado;
      pintar();
      porId('cert-aviso-titulo').tabIndex = -1;
      porId('cert-aviso-titulo').focus();
    } catch (error) {
      errorForm.textContent = error.message || 'No pudimos enviar tu solicitud.';
      errorForm.hidden = false;
      errorForm.focus();
    } finally {
      enviar.disabled = false;
      enviar.textContent = accion;
    }
  };
  cargar();
}
