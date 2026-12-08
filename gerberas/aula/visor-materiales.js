const PDFJS = 'https://cdn.jsdelivr.net/npm/pdfjs-dist@4.10.38/legacy/build/pdf.min.mjs';
const PDFJS_WORKER = 'https://cdn.jsdelivr.net/npm/pdfjs-dist@4.10.38/legacy/build/pdf.worker.min.mjs';
const SHEETJS = 'https://cdn.sheetjs.com/xlsx-0.20.3/package/xlsx.mjs';

const visor = document.getElementById('visor-material');
const dentro = (selector) => visor.querySelector(selector);
const titulo = dentro('#visor-material-titulo');
const descarga = dentro('[data-descarga]');
const contenido = dentro('[data-contenido]');
const estado = dentro('[data-estado]');
const vista = dentro('[data-vista]');
const navegacionPdf = dentro('[data-pdf]');
const excel = dentro('[data-excel]');
const hojas = dentro('#visor-material-hoja');
const pagina = dentro('[data-pagina]');
const anterior = dentro('[data-anterior]');
const siguiente = dentro('[data-siguiente]');
const zoom = dentro('[data-zoom]');
let actual;

function liberar() {
  const material = actual;
  actual = undefined;
  if (!material) return;
  material.control.abort();
  material.render?.cancel();
  material.carga?.destroy().catch(() => {});
}

function textoEstado(texto) {
  estado.textContent = texto;
  estado.hidden = !texto;
}

function problema() {
  navegacionPdf.hidden = true;
  excel.hidden = true;
  vista.hidden = true;
  vista.replaceChildren();
  textoEstado('No pudimos abrir la vista previa. Puedes descargar el archivo o cerrar el visor y volver a intentarlo.');
}

async function pintarPagina(material) {
  const { pdf, numero, ampliado } = material;
  anterior.disabled = siguiente.disabled = zoom.disabled = true;
  try {
    const hoja = await pdf.getPage(numero);
    if (actual !== material) return;
    const base = hoja.getViewport({ scale: 1 });
    const ancho = Math.max(1, Math.min(820, contenido.clientWidth - 28)) * (ampliado ? 1.65 : 1);
    const densidad = Math.min(devicePixelRatio || 1, 2);
    const viewport = hoja.getViewport({ scale: ancho * densidad / base.width });
    const canvas = document.createElement('canvas');
    canvas.width = Math.floor(viewport.width);
    canvas.height = Math.floor(viewport.height);
    canvas.style.width = `${ancho}px`;
    canvas.classList.toggle('visor-material__ampliado', ampliado);
    canvas.setAttribute('role', 'img');
    canvas.setAttribute('aria-label', `Página ${numero} de ${pdf.numPages}`);

    material.render = hoja.render({ canvasContext: canvas.getContext('2d', { alpha: false }), viewport });
    await material.render.promise;
    if (actual !== material) return;
    material.render = undefined;
    vista.replaceChildren(canvas);
    vista.hidden = false;
    textoEstado('');
    pagina.textContent = `Página ${numero} de ${pdf.numPages}`;
    zoom.setAttribute('aria-pressed', String(ampliado));
    zoom.textContent = ampliado ? 'Ajustar' : 'Ampliar';
    zoom.disabled = false;
    anterior.disabled = numero === 1;
    siguiente.disabled = numero === pdf.numPages;
    navegacionPdf.hidden = false;
    contenido.scrollTo(0, 0);
    hoja.cleanup();
  } catch (_) {
    if (actual === material) problema();
  }
}

function encabezadoCelda(fila, alcance, texto) {
  const celda = document.createElement('th');
  celda.scope = alcance;
  celda.textContent = texto;
  fila.append(celda);
}

function pintarHoja(material) {
  const { libro, utilidades } = material;
  const nombre = hojas.value;
  const hoja = libro.Sheets[nombre];
  if (!hoja?.['!ref']) {
    vista.replaceChildren();
    vista.hidden = true;
    textoEstado('Esta hoja está vacía.');
    return;
  }
  const limites = utilidades.decode_range(hoja['!ref']);
  const ultimaFila = Math.min(limites.e.r, limites.s.r + 249);
  const ultimaColumna = Math.min(limites.e.c, limites.s.c + 39);
  const tabla = document.createElement('table');
  tabla.className = 'visor-material__tabla';
  tabla.setAttribute('aria-label', nombre);
  const encabezado = tabla.createTHead().insertRow();
  encabezadoCelda(encabezado, 'col', '');
  for (let columna = limites.s.c; columna <= ultimaColumna; columna++) {
    encabezadoCelda(encabezado, 'col', utilidades.encode_col(columna));
  }
  const cuerpo = tabla.createTBody();
  for (let numero = limites.s.r; numero <= ultimaFila; numero++) {
    const fila = cuerpo.insertRow();
    encabezadoCelda(fila, 'row', numero + 1);
    for (let columna = limites.s.c; columna <= ultimaColumna; columna++) {
      const celda = hoja[utilidades.encode_cell({ r: numero, c: columna })];
      fila.insertCell().textContent = celda?.w ?? celda?.v ?? '';
    }
  }
  vista.replaceChildren(tabla);
  vista.hidden = false;
  textoEstado(ultimaFila < limites.e.r || ultimaColumna < limites.e.c
    ? 'Se muestra el inicio de la hoja. Descarga el Excel para ver todas las celdas.' : '');
  contenido.scrollTo(0, 0);
}

async function abrir(enlace, nombre, tipo) {
  liberar();
  const control = new AbortController();
  const material = { control, numero: 1, ampliado: false };
  actual = material;
  titulo.textContent = nombre;
  descarga.href = enlace.href;
  descarga.download = enlace.download || new URL(enlace.href).pathname.split('/').pop();
  navegacionPdf.hidden = true;
  excel.hidden = true;
  vista.replaceChildren();
  vista.hidden = true;
  textoEstado('Abriendo el material…');
  visor.showModal();
  document.body.classList.add('visor-material-abierto');

  try {
    const [lib, archivo] = await Promise.all([
      import(tipo === 'pdf' ? PDFJS : SHEETJS),
      fetch(enlace.href, { signal: control.signal }).then((respuesta) => {
        if (!respuesta.ok) throw new Error('Material no disponible');
        return respuesta.arrayBuffer();
      }),
    ]);
    if (actual !== material) return;
    if (tipo === 'pdf') {
      lib.GlobalWorkerOptions.workerSrc = PDFJS_WORKER;
      material.carga = lib.getDocument({ data: archivo, isEvalSupported: false });
      material.pdf = await material.carga.promise;
      if (actual === material) pintarPagina(material);
    } else {
      material.utilidades = lib.utils;
      material.libro = lib.read(archivo, { type: 'array', cellFormula: false, cellHTML: false });
      hojas.replaceChildren(...material.libro.SheetNames.map((hoja) => new Option(hoja, hoja)));
      excel.hidden = false;
      pintarHoja(material);
    }
  } catch (_) {
    if (actual === material) problema();
  }
}

for (const tarjeta of document.querySelectorAll('.material-row')) {
  const enlace = tarjeta.querySelector('a[download]');
  const nombre = tarjeta.querySelector('h3').textContent;
  const tipo = tarjeta.classList.contains('tipo-xlsx') ? 'xlsx' : 'pdf';
  const botones = document.createElement('div');
  botones.className = 'material-acciones';
  const boton = document.createElement('button');
  boton.type = 'button';
  boton.className = 'btn-descargar';
  boton.textContent = 'Ver material';
  boton.setAttribute('aria-label', `Ver material: ${nombre}`);
  boton.addEventListener('click', () => abrir(enlace, nombre, tipo));
  enlace.before(botones);
  botones.append(boton, enlace);
}

anterior.addEventListener('click', () => {
  actual.numero--;
  pintarPagina(actual);
});
siguiente.addEventListener('click', () => {
  actual.numero++;
  pintarPagina(actual);
});
zoom.addEventListener('click', () => {
  actual.ampliado = !actual.ampliado;
  pintarPagina(actual);
});
hojas.addEventListener('change', () => pintarHoja(actual));
visor.addEventListener('close', () => {
  if (visor.open) return;
  liberar();
  vista.replaceChildren();
  document.body.classList.remove('visor-material-abierto');
});
