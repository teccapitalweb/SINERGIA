import { escalarReceta, calcularAporte } from './calculos-soluciones-nutritivas.js?v=1';

const MAX_PRODUCTOS = 20;
const formato = new Intl.NumberFormat('es-MX', { maximumFractionDigits: 4 });
const formatoPequeno = new Intl.NumberFormat('es-MX', { notation: 'scientific', maximumFractionDigits: 4 });
let siguienteInstancia = 0;

const numero = valor => /^(?:\d+(?:[.,]\d+)?|[.,]\d+)$/.test(valor.trim())
  ? Number(valor.trim().replace(',', '.')) : NaN;
const cantidad = valor => (valor > 0 && valor < .0001 ? formatoPequeno : formato).format(valor);
const campo = (nombre, etiqueta, atributos = '') => `<label class="sst__campo"><span>${etiqueta}</span><input name="${nombre}" ${atributos}></label>`;
const decimal = (nombre, etiqueta) => campo(nombre, etiqueta, 'required inputmode="decimal" maxlength="24" autocomplete="off"');

function crearProducto(datos = {}) {
  const fila = document.createElement('fieldset');
  fila.className = 'sst__producto';
  fila.innerHTML = `<legend></legend><div class="sst__producto-grid">
    ${campo('producto', 'Nombre', 'required maxlength="70" autocomplete="off"')}
    ${decimal('cantidad', 'Cantidad')}
    <label class="sst__campo"><span>Unidad</span><select name="unidad"><option value="g">g</option><option value="mL">mL</option></select></label>
    <button type="button" class="sst__secundario sst__quitar" data-quitar>Quitar</button>
  </div>`;
  fila.querySelector('[name="producto"]').value = datos.nombre || '';
  fila.querySelector('[name="cantidad"]').value = datos.cantidad ?? '';
  fila.querySelector('[name="unidad"]').value = datos.unidad === 'mL' ? 'mL' : 'g';
  return fila;
}

function actualizarProductos(lista, agregar, totalProductos) {
  const total = lista.children.length;
  Array.from(lista.children).forEach((fila, i) => {
    fila.querySelector('legend').textContent = `Producto ${i + 1}`;
    const quitar = fila.querySelector('[data-quitar]');
    quitar.disabled = total === 1;
    quitar.setAttribute('aria-label', `Quitar producto ${i + 1}`);
  });
  agregar.disabled = total >= MAX_PRODUCTOS;
  totalProductos.textContent = total + (total === 1 ? ' producto' : ' productos');
}

function bloqueImporte(etiqueta, valor, unidad) {
  const bloque = document.createElement('div');
  bloque.className = 'sst__importe';
  const termino = document.createElement('dt');
  const medida = document.createElement('dd');
  termino.textContent = etiqueta;
  medida.textContent = `${cantidad(valor)} ${unidad}`;
  bloque.append(termino, medida);
  return bloque;
}

function mostrarReceta(salida, resultado, volumen) {
  const nota = document.createElement('p');
  nota.className = 'sst__dato';
  nota.textContent = `Para ${cantidad(volumen)} L · Factor ×${cantidad(resultado.factor)}`;
  const lista = document.createElement('dl');
  lista.className = 'sst__resultados';
  lista.append(...resultado.insumos.map(x => bloqueImporte(x.nombre, x.cantidad, x.unidad)));
  salida.replaceChildren(nota, lista);
}

function mostrarAporte(salida, resultado, volumen) {
  const nota = document.createElement('p');
  nota.className = resultado.excedente > 0 ? 'sst__excedente' : 'sst__dato';
  if (resultado.excedente > 0) {
    nota.textContent = `El agua supera el objetivo en ${cantidad(resultado.excedente)} mg/L. El cálculo da 0 g de producto.`;
  } else if (resultado.diferencia === 0) {
    nota.textContent = 'El aporte del agua ya alcanza el objetivo.';
  } else {
    nota.textContent = `Aporte faltante de ${cantidad(resultado.diferencia)} mg/L para ${cantidad(volumen)} L.`;
  }
  const lista = document.createElement('dl');
  lista.className = 'sst__resultados';
  lista.append(
    bloqueImporte('Masa de producto', resultado.masaProductoG, 'g'),
    bloqueImporte('Elemento que falta', resultado.masaElementoG, 'g')
  );
  salida.replaceChildren(nota, lista);
}

function validarCampo(input, valido) {
  if (valido) input.removeAttribute('aria-invalid');
  else input.setAttribute('aria-invalid', 'true');
  return !valido;
}

function almacenamientoLocal() {
  try { return globalThis.localStorage; } catch { return null; }
}

export function leerRecetaGuardada(almacen, clave) {
  let bruto;
  try {
    bruto = almacen.getItem(clave);
  } catch {
    return { estado: 'no-disponible' };
  }
  if (bruto === null) return { estado: 'sin-receta', bruto };
  try {
    const receta = JSON.parse(bruto);
    if (escalarReceta(receta)) return { estado: 'guardada', bruto, receta };
  } catch { /* El guardado ilegible se conserva. */ }
  return { estado: 'ilegible', bruto };
}

export function guardarRecetaLocal(almacen, clave, revision, receta) {
  const actual = leerRecetaGuardada(almacen, clave);
  if (actual.estado === 'no-disponible' || actual.estado === 'ilegible') return actual;
  if (actual.bruto !== revision.bruto) return { estado: 'conflicto' };
  if (!escalarReceta(receta)) return { estado: 'ilegible' };
  const bruto = JSON.stringify({ ...actual.receta, ...receta });
  try {
    almacen.setItem(clave, bruto);
    return { estado: 'guardada', bruto };
  } catch {
    return { estado: 'no-disponible' };
  }
}

export function montarSimuladorSoluciones(contenedor, { cuenta } = {}) {
  const instancia = `sst-${++siguienteInstancia}`;
  const clave = typeof cuenta === 'string' && cuenta.trim() ? `sinergia:soluciones:v1:${encodeURIComponent(cuenta)}` : '';
  const almacen = clave ? almacenamientoLocal() : null;
  let revision = clave ? leerRecetaGuardada(almacen, clave) : null;
  const control = new AbortController();
  const escucha = { signal: control.signal };
  const raiz = document.createElement('section');
  raiz.className = 'sst';
  raiz.setAttribute('aria-labelledby', `${instancia}-titulo`);
  raiz.innerHTML = `
    <header class="sst__cabecera">
      <h2 id="${instancia}-titulo">Simulador de soluciones nutritivas</h2>
      <p>Adapta una receta al volumen que necesitas o calcula cuánto producto usar para alcanzar un aporte.</p>
    </header>
    <div class="sst__tabs" role="tablist" aria-label="Cálculos disponibles">
      <button type="button" role="tab" id="${instancia}-receta" aria-controls="${instancia}-panel-receta" aria-selected="true">Escalar receta</button>
      <button type="button" role="tab" id="${instancia}-aporte" aria-controls="${instancia}-panel-aporte" aria-selected="false" tabindex="-1">Calcular aporte</button>
    </div>
    <section class="sst__panel" id="${instancia}-panel-receta" role="tabpanel" aria-labelledby="${instancia}-receta">
      <form class="sst__form" data-form-receta novalidate>
        <fieldset class="sst__grupo">
          <legend>Volúmenes de la receta</legend>
          <div class="sst__grid sst__grid--volumen">
            ${decimal('volumenBase', 'Volumen original (L)')}
            ${decimal('volumenFinal', 'Volumen final (L)')}
          </div>
          <details class="sst__datos" data-datos-receta>
            <summary>Datos de la receta <span>(opcionales)</span></summary>
            <div class="sst__grid">
              ${campo('nombre', 'Nombre de la receta', 'maxlength="70" autocomplete="off"')}
              ${campo('cultivo', 'Cultivo', 'maxlength="50" autocomplete="off"')}
              ${campo('etapa', 'Etapa', 'maxlength="50" autocomplete="off"')}
            </div>
          </details>
          <p class="sst__ayuda">Usa punto o coma decimal y escribe los miles sin separador.</p>
        </fieldset>
        <div class="sst__encabezado-insumos">
          <h3>Productos</h3><span data-total-productos></span>
        </div>
        <div class="sst__insumos" data-insumos></div>
        <div class="sst__acciones">
          <button type="button" class="sst__secundario" data-agregar>Añadir producto</button>
          <button type="submit" class="sst__principal">Ver receta ajustada</button>
        </div>
        <p class="sst__error" data-error role="alert" hidden></p>
        <div class="sst__guardar" ${clave ? '' : 'hidden'}>
          <button type="button" class="sst__secundario" data-guardar>Guardar receta</button>
          <p>Tu cuenta conserva una receta en este navegador.</p>
          <p data-guardado role="status"></p>
          <button type="button" class="sst__secundario" data-recuperar hidden>Abrir guardado reciente</button>
        </div>
      </form>
      <section class="sst__salida" aria-labelledby="${instancia}-resultado-receta" tabindex="-1">
        <h3 id="${instancia}-resultado-receta">Receta ajustada</h3>
        <div data-resultado role="status"><p>Ingresa los volúmenes y los productos de la receta original.</p></div>
        <button type="button" class="sst__secundario sst__editar" data-editar>Volver a los datos</button>
      </section>
    </section>
    <section class="sst__panel" id="${instancia}-panel-aporte" role="tabpanel" aria-labelledby="${instancia}-aporte" hidden>
      <form class="sst__form" data-form-aporte novalidate>
        <fieldset class="sst__grupo">
          <legend>Datos del aporte</legend>
          <div class="sst__grid sst__grid--aporte">
            ${decimal('volumenFinal', 'Volumen final (L)')}
            ${decimal('objetivo', 'Objetivo del elemento (mg/L)')}
            <label class="sst__campo"><span>Aporte del agua (mg/L)</span>
              <input name="aporteAgua" inputmode="decimal" maxlength="24" placeholder="0" aria-describedby="${instancia}-agua" autocomplete="off">
              <small id="${instancia}-agua">En blanco se usa 0 mg/L.</small>
            </label>
            ${decimal('porcentaje', 'Porcentaje elemental en la etiqueta (%)')}
          </div>
          <p class="sst__ayuda">Usa el mismo elemento en el objetivo, el agua y la etiqueta. Si la etiqueta indica P₂O₅ o K₂O, convierte a fósforo (P) o potasio (K) elemental antes de calcular.</p>
          <details class="sst__datos sst__referencia">
            <summary>Cómo leer el porcentaje</summary>
            <p>La masa total del producto se calcula con el porcentaje en peso del elemento. <a href="https://www.soiltest.vt.edu/content/pubs_ext_vt_edu/en/430/430-100/430-100.html#fertilizer-analysis" target="_blank" rel="noopener noreferrer">Guía de Virginia Tech</a>.</p>
          </details>
        </fieldset>
        <div class="sst__acciones"><button type="submit" class="sst__principal">Ver aporte calculado</button></div>
        <p class="sst__error" data-error role="alert" hidden></p>
      </form>
      <section class="sst__salida" aria-labelledby="${instancia}-resultado-aporte" tabindex="-1">
        <h3 id="${instancia}-resultado-aporte">Aporte calculado</h3>
        <div data-resultado role="status"><p>Ingresa el volumen, el objetivo y el porcentaje del elemento.</p></div>
        <button type="button" class="sst__secundario sst__editar" data-editar>Volver a los datos</button>
      </section>
    </section>`;
  contenedor.replaceChildren(raiz);

  const forms = [...raiz.querySelectorAll('form')];
  const [receta, aporte] = forms;
  const insumos = receta.querySelector('[data-insumos]');
  const agregar = receta.querySelector('[data-agregar]');
  const totalProductos = receta.querySelector('[data-total-productos]');
  const estadoGuardado = receta.querySelector('[data-guardado]');
  const recuperar = receta.querySelector('[data-recuperar]');
  const guardar = receta.querySelector('[data-guardar]');

  function obtenerReceta() {
    const { nombre, cultivo, etapa, volumenBase, volumenFinal } = receta.elements;
    return {
      nombre: nombre.value.trim(), cultivo: cultivo.value.trim(), etapa: etapa.value.trim(),
      volumenBase: volumenBase.value, volumenFinal: volumenFinal.value,
      insumos: Array.from(insumos.children, fila => ({
        nombre: fila.querySelector('[name="producto"]').value.trim(),
        cantidad: fila.querySelector('[name="cantidad"]').value,
        unidad: fila.querySelector('[name="unidad"]').value
      }))
    };
  }

  function obtenerAporte() {
    const { volumenFinal, objetivo, aporteAgua, porcentaje } = aporte.elements;
    return { volumenFinal: volumenFinal.value, objetivo: objetivo.value,
      aporteAgua: aporteAgua.value.trim() || '0', porcentaje: porcentaje.value };
  }

  function calcular(form, anunciar = false) {
    const escala = form === receta;
    const datos = escala ? obtenerReceta() : obtenerAporte();
    const resultado = escala ? escalarReceta(datos) : calcularAporte(datos);
    const salida = form.parentElement.querySelector('[data-resultado]');
    const error = form.querySelector('[data-error]');
    if (!resultado) {
      const pendiente = escala ? 'Completa los volúmenes y todos los productos para ver la receta ajustada.'
        : 'Completa los datos para ver el aporte calculado.';
      if (salida.textContent !== pendiente) salida.textContent = pendiente;
      if (!anunciar) return null;
      const incorrectos = Array.from(form.querySelectorAll('[inputmode="decimal"], [name="producto"]')).filter(input => {
        const valor = numero(input.value);
        const valido = input.name === 'producto' ? !!input.value.trim()
          : input.name === 'aporteAgua' && !input.value.trim() ? true
          : input.name === 'porcentaje' ? valor > 0 && valor <= 100
          : valor <= 1_000_000_000 && (['objetivo', 'aporteAgua'].includes(input.name) ? valor >= 0 : valor > 0);
        return validarCampo(input, valido);
      });
      error.textContent = incorrectos.length ? (escala
        ? 'Escribe volúmenes y cantidades mayores que cero, y nombra cada producto.'
        : 'Revisa el volumen, los valores en mg/L y el porcentaje de la etiqueta (mayor que 0 y hasta 100).')
        : 'Los valores superan el rango admitido. Revisa las unidades y ajusta los datos.';
      error.hidden = false;
      (incorrectos[0] || form.querySelector('input')).focus();
      return null;
    }
    error.hidden = true;
    for (const input of form.querySelectorAll('[aria-invalid]')) input.removeAttribute('aria-invalid');
    if (escala) mostrarReceta(salida, resultado, numero(datos.volumenFinal));
    else mostrarAporte(salida, resultado, numero(datos.volumenFinal));
    return resultado;
  }

  function cargarReceta(guardada) {
    for (const nombre of ['nombre', 'cultivo', 'etapa', 'volumenBase', 'volumenFinal']) {
      const input = receta.elements[nombre];
      input.value = String(guardada[nombre] ?? '');
    }
    receta.querySelector('[data-datos-receta]').open = Boolean(guardada.nombre || guardada.cultivo || guardada.etapa);
    insumos.replaceChildren(...guardada.insumos.map(crearProducto));
    actualizarProductos(insumos, agregar, totalProductos);
    calcular(receta);
    estadoGuardado.textContent = 'Receta guardada recuperada en este navegador.';
  }

  if (revision?.receta) cargarReceta(revision.receta);
  else {
    insumos.append(crearProducto());
    actualizarProductos(insumos, agregar, totalProductos);
    if (revision?.estado === 'ilegible') estadoGuardado.textContent = 'No se pudo abrir el guardado anterior. Tus datos siguen en este navegador.';
  }

  const tabs = [...raiz.querySelectorAll('[role="tab"]')];
  function cambiarTab(nuevo) {
    for (const tab of tabs) {
      const activa = tab === nuevo;
      tab.tabIndex = activa ? 0 : -1;
      tab.setAttribute('aria-selected', String(activa));
      raiz.querySelector('#' + tab.getAttribute('aria-controls')).hidden = !activa;
    }
  }

  for (const [i, tab] of tabs.entries()) {
    tab.addEventListener('click', () => cambiarTab(tab), escucha);
    tab.addEventListener('keydown', evento => {
      const teclas = ['ArrowLeft', 'ArrowRight', 'Home', 'End'];
      if (!teclas.includes(evento.key)) return;
      evento.preventDefault();
      const nuevo = tabs[evento.key === 'Home' ? 0 : evento.key === 'End' ? tabs.length - 1 : 1 - i];
      cambiarTab(nuevo);
      nuevo.focus();
    }, escucha);
  }

  for (const form of forms) {
    form.addEventListener('input', evento => {
      evento.target.removeAttribute('aria-invalid');
      form.querySelector('[data-error]').hidden = true;
      if (form === receta && recuperar.hidden) estadoGuardado.textContent = '';
      if (!['nombre', 'cultivo', 'etapa'].includes(evento.target.name)) calcular(form);
    }, escucha);
    form.addEventListener('submit', evento => {
      evento.preventDefault();
      if (!calcular(form, true)) return;
      const salida = form.parentElement.querySelector('.sst__salida');
      salida.focus({ preventScroll: true });
      salida.scrollIntoView({ block: 'start' });
    }, escucha);
    form.parentElement.querySelector('[data-editar]').addEventListener('click', () => {
      const campo = form.querySelector('input');
      campo.focus({ preventScroll: true });
      form.scrollIntoView({ block: 'start' });
    }, escucha);
  }

  agregar.addEventListener('click', () => {
    if (insumos.children.length >= MAX_PRODUCTOS) return;
    const fila = crearProducto();
    insumos.append(fila);
    actualizarProductos(insumos, agregar, totalProductos);
    calcular(receta);
    fila.querySelector('input').focus();
  }, escucha);
  insumos.addEventListener('click', evento => {
    const quitar = evento.target.closest('[data-quitar]');
    if (!quitar || insumos.children.length <= 1) return;
    const fila = quitar.closest('fieldset');
    const contigua = fila.nextElementSibling || fila.previousElementSibling;
    fila.remove();
    actualizarProductos(insumos, agregar, totalProductos);
    receta.querySelector('[data-error]').hidden = true;
    if (recuperar.hidden) estadoGuardado.textContent = '';
    calcular(receta);
    contigua.querySelector('input').focus();
  }, escucha);
  recuperar.addEventListener('click', () => {
    const reciente = leerRecetaGuardada(almacen, clave);
    if (reciente.estado !== 'guardada' && reciente.estado !== 'sin-receta') {
      estadoGuardado.textContent = 'El guardado no pudo abrirse. Los datos de esta pestaña siguen en el formulario.';
      return;
    }
    revision = reciente;
    recuperar.hidden = true;
    if (reciente.receta) {
      cargarReceta(reciente.receta);
      receta.elements.volumenBase.focus();
    } else {
      estadoGuardado.textContent = 'La otra pestaña quitó el guardado. Puedes guardar los datos de esta pestaña.';
      guardar.focus();
    }
  }, escucha);
  guardar.addEventListener('click', async () => {
    if (!clave || !calcular(receta, true)) return;
    const datos = obtenerReceta();
    if (!datos.nombre) {
      estadoGuardado.textContent = 'Escribe un nombre para guardar la receta.';
      receta.querySelector('[data-datos-receta]').open = true;
      receta.elements.nombre.focus();
      return;
    }
    const escribir = () => control.signal.aborted ? null : guardarRecetaLocal(almacen, clave, revision, datos);
    guardar.disabled = true;
    recuperar.disabled = true;
    let respuesta;
    try {
      respuesta = navigator.locks ? await navigator.locks.request(clave, escribir) : escribir();
    } catch {
      respuesta = escribir();
    } finally {
      guardar.disabled = false;
      recuperar.disabled = false;
    }
    if (!respuesta || control.signal.aborted) return;
    recuperar.hidden = respuesta.estado !== 'conflicto';
    if (respuesta.estado === 'guardada') {
      revision = respuesta;
      estadoGuardado.textContent = 'Receta guardada en este navegador.';
    } else if (respuesta.estado === 'conflicto') {
      estadoGuardado.textContent = 'Otra pestaña cambió el guardado. Tu borrador sigue aquí. Abrir el guardado reciente reemplaza el borrador del formulario.';
    } else if (respuesta.estado === 'ilegible') {
      estadoGuardado.textContent = 'No se pudo leer el guardado anterior. Sus datos siguen en este navegador.';
    } else {
      estadoGuardado.textContent = 'Este navegador no pudo guardar la receta.';
    }
  }, escucha);

  return () => {
    control.abort();
    raiz.remove();
  };
}
