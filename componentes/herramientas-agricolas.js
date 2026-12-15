import { guardarRegistro, leerBitacora } from './bitacora-agricola.js?v=1';

const formatoNumero = new Intl.NumberFormat('es-MX', { maximumFractionDigits: 3 });
const formatoPesos = new Intl.NumberFormat('es-MX', { style: 'currency', currency: 'MXN' });
const cantidad = (valor, unidad) => formatoNumero.format(valor) + (unidad ? ' ' + unidad : '');
const pesos = valor => formatoPesos.format(valor);
const p = (nombre, etiqueta, min, max, step = 'any') => ({ nombre, etiqueta, min, max, step, tipo: 'number' });

function aplicacion(d) {
  const requerido = d.area * d.dosis;
  const diferencia = requerido - d.inventario;
  const saldo = Math.abs(diferencia) <= Number.EPSILON * Math.max(1, requerido, d.inventario) * 2 ? 0 : diferencia;
  const faltante = Math.max(0, saldo);
  return {
    requerido, faltante, sobrante: Math.max(0, -saldo),
    cobertura: Math.min(100, d.inventario / requerido * 100),
    costoAplicacion: requerido * d.costo, costoCompra: faltante * d.costo,
  };
}

function zafra(d) {
  const escenario = (nombre, rendimiento) => {
    const toneladas = d.area * rendimiento;
    const cargas = toneladas / d.capacidad;
    const viajes = toneladas > 0 ? Math.max(1, Math.ceil(cargas - cargas * Number.EPSILON * 2)) : 0;
    const ingresos = toneladas * d.precio;
    const costo = d.area * d.costoHectarea + viajes * d.costoViaje;
    return { nombre, rendimiento, toneladas, viajes, ingresos, costo, margen: ingresos - costo };
  };
  const base = escenario('Base', d.rendimiento);
  return {
    base,
    escenarios: [
      escenario('Bajo', d.rendimiento * (1 - d.variacion / 100)),
      base,
      escenario('Alto', d.rendimiento * (1 + d.variacion / 100)),
    ],
    margenHectarea: base.margen / d.area,
    precioEquilibrio: base.toneladas > 0 ? base.costo / base.toneladas : null,
  };
}

function riego(d) {
  const litrosPorEmisor = d.caudal * d.minutos / 60;
  const litros = litrosPorEmisor * d.emisores;
  const litrosSemana = litros * d.frecuencia;
  const masaNutriente = d.concentracion === null ? null : d.concentracion * litros / 1000;
  return { litrosPorEmisor, litros, litrosSemana, costoSemana: litrosSemana / 1000 * d.costoAgua, masaNutriente };
}

function gerberas(d) {
  const unidades = valor => Math.floor(valor + valor * Number.EPSILON * 2);
  const cosechados = unidades(d.plantas * d.tallosPorPlanta);
  const vendibles = unidades(cosechados * (100 - d.merma) / 100);
  const precio = Math.round(d.precio * 100);
  const costoFijo = Math.round(d.costoFijo * 100);
  const costoPorTallo = Math.round(d.costoPorTallo * 100);
  const ingresos = vendibles * precio;
  const costo = costoFijo + vendibles * costoPorTallo;
  const contribucion = precio - costoPorTallo;
  return {
    cosechados, vendibles, descartados: cosechados - vendibles,
    ingresos: ingresos / 100, costo: costo / 100, margen: (ingresos - costo) / 100,
    precioEquilibrio: vendibles ? Math.ceil(costo / vendibles) / 100 : null,
    tallosEquilibrio: contribucion > 0 ? Math.ceil(costoFijo / contribucion) : null,
  };
}

function habanero(d) {
  const cosechados = Math.round(d.cosecha * 1000);
  const vendibles = Math.round(cosechados * (100 - d.merma) / 100);
  const cajas = Math.ceil(vendibles / Math.round(d.capacidadCaja * 1000));
  const ingresos = Math.round(vendibles * Math.round(d.precio * 100) / 1000);
  const costo = Math.round(d.costoLote * 100) + cajas * Math.round(d.costoCaja * 100);
  return {
    vendibles: vendibles / 1000,
    descartados: (cosechados - vendibles) / 1000,
    cajas,
    ingresos: ingresos / 100,
    costo: costo / 100,
    margen: (ingresos - costo) / 100,
    precioEquilibrio: vendibles ? Math.ceil(costo * 1000 / vendibles) / 100 : null,
  };
}

export const herramientasAgricolas = Object.freeze({
  biofertilizantes: {
    title: 'Bitácora de Aplicación',
    description: 'Calcula cuánto insumo necesitas, qué queda en inventario y cuánto costará la aplicación.',
    course: 'Biofertilizantes',
    theme: 'bio',
    example: { area: 8, unidad: 'L', dosis: 1.5, inventario: 30, costo: 120 },
    formula: 'Insumo requerido = superficie × dosis capturada.',
    disclaimer: 'Captura la dosis autorizada que figure en la etiqueta. El cálculo usa un solo insumo y la misma unidad para la dosis, el inventario y el costo.',
    fields: [
      p('area', 'Superficie (ha)', .01, 100000),
      { nombre: 'unidad', etiqueta: 'Unidad del insumo', tipo: 'select', opciones: { L: 'Litros (L)', kg: 'Kilogramos (kg)' } },
      p('dosis', 'Dosis indicada en etiqueta (L o kg/ha)', .001, 100000),
      p('inventario', 'Inventario disponible (L o kg)', 0, 1000000),
      p('costo', 'Costo por L o kg (MXN)', 0, 1000000),
    ],
    calculate: aplicacion,
    metrics: (r, d) => [
      ['Insumo requerido', cantidad(r.requerido, d.unidad), 'Para ' + cantidad(d.area, 'ha')],
      ['Costo de la aplicación', pesos(r.costoAplicacion), 'Valor del insumo consumido'],
      r.faltante > 0
        ? ['Por comprar', cantidad(r.faltante, d.unidad), pesos(r.costoCompra) + ' de compra estimada']
        : ['Inventario restante', cantidad(r.sobrante, d.unidad), 'Después de la aplicación prevista'],
    ],
    details: (r, d) => [
      ['Existencias capturadas', cantidad(d.inventario, d.unidad)],
      ['Cobertura del inventario', cantidad(r.cobertura, '%')],
    ],
  },
  'cana-de-azucar': {
    title: 'Planificador de Zafra',
    description: 'Compara la producción, los viajes de transporte y el margen esperado de tu parcela.',
    course: 'Caña de Azúcar',
    theme: 'zafra',
    example: { area: 3, rendimiento: 60, variacion: 15, precio: 1000, costoHectarea: 36000, capacidad: 26, costoViaje: 4600 },
    formula: 'Margen = ingresos por cosecha − costo del cultivo − fletes.',
    disclaimer: 'Usa el precio estimado que recibirías por tonelada. Captura los costos del cultivo sin flete para evitar contarlo dos veces. Los costos y el ingreso son estimaciones.',
    fields: [
      p('area', 'Superficie (ha)', .01, 100000),
      p('rendimiento', 'Rendimiento base (t/ha)', 0, 500),
      p('variacion', 'Variación del rendimiento (± %)', 0, 100),
      p('precio', 'Precio de venta (MXN/t)', 0, 1000000),
      p('costoHectarea', 'Costo del cultivo (MXN/ha)', 0, 100000000),
      p('capacidad', 'Capacidad por viaje (t)', .01, 1000),
      p('costoViaje', 'Costo por viaje (MXN)', 0, 1000000),
    ],
    calculate: zafra,
    metrics: r => [
      ['Cosecha estimada', cantidad(r.base.toneladas, 't'), 'Escenario base'],
      ['Viajes necesarios', cantidad(r.base.viajes), 'Incluye el último viaje parcial'],
      ['Margen estimado', pesos(r.base.margen), pesos(r.margenHectarea) + ' por hectárea'],
    ],
    details: r => [
      ['Ingresos estimados', pesos(r.base.ingresos)],
      ['Costo total', pesos(r.base.costo)],
      ['Precio de equilibrio por tonelada', r.precioEquilibrio === null ? '—' : pesos(r.precioEquilibrio)],
    ],
  },
  'soluciones-nutritivas': {
    title: 'Mesa de Riego',
    description: 'Calcula el consumo de agua de tu sector y registra tus lecturas de pH y conductividad.',
    course: 'Soluciones Nutritivas',
    theme: 'riego',
    example: { caudal: 2, emisores: 120, minutos: 60, frecuencia: 7, costoAgua: 22, concentracion: 150, ph: 6.4, ce: 1.2 },
    formula: 'Litros por riego = caudal × emisores activos × minutos ÷ 60. Masa teórica (g) = concentración (mg/L) × litros por riego ÷ 1,000.',
    disclaimer: 'El volumen supone un caudal constante. Registra lecturas de tu equipo y, si la tienes, la concentración indicada en el ejercicio.',
    fields: [
      p('caudal', 'Caudal por emisor (L/h)', .001, 100000),
      p('emisores', 'Emisores activos al mismo tiempo', 1, 1000000, 1),
      p('minutos', 'Duración del riego (min)', .01, 1440),
      p('frecuencia', 'Riegos por semana', 0, 10080, 1),
      p('costoAgua', 'Costo del agua (MXN/m³)', 0, 1000000),
      { ...p('concentracion', 'Concentración del ejercicio (mg/L)', 0, 1000000), opcional: true },
      { ...p('ph', 'pH medido', 0, 14), opcional: true },
      { ...p('ce', 'Conductividad medida (mS/cm)', 0, 1000000), opcional: true },
    ],
    calculate: riego,
    metrics: r => [
      ['Agua por riego', cantidad(r.litros, 'L'), cantidad(r.litrosPorEmisor, 'L por emisor')],
      ['Agua por semana', cantidad(r.litrosSemana / 1000, 'm³'), cantidad(r.litrosSemana, 'L')],
      ['Costo semanal del agua', pesos(r.costoSemana), 'Estimado con tu tarifa'],
    ],
    details: (r, d) => [
      ['Masa teórica de nutriente por riego', r.masaNutriente === null ? 'Sin concentración' : cantidad(r.masaNutriente, 'g')],
      ['pH registrado', d.ph === null ? 'Sin lectura' : cantidad(d.ph)],
      ['Conductividad registrada', d.ce === null ? 'Sin lectura' : cantidad(d.ce, 'mS/cm')],
    ],
  },
  gerberas: {
    title: 'Mesa de Gerberas',
    description: 'Estima cuántos tallos puedes vender por semana, cuánto ingresaría y qué precio necesitas para cubrir tus costos.',
    course: 'Cultivo y Manejo de Gerberas',
    theme: 'gerberas',
    example: { plantas: 200, tallosPorPlanta: 2, merma: 10, precio: 8, costoFijo: 1100, costoPorTallo: 2.50 },
    formula: 'Tallos vendibles = tallos cosechados menos la merma. Margen = ingresos − costos fijos y variables.',
    disclaimer: 'Usa datos de la misma semana. Anota cada gasto una sola vez. El costo por tallo se aplica solo a los tallos que estimas vender.',
    fields: [
      p('plantas', 'Plantas productivas', 1, 1000000, 1),
      p('tallosPorPlanta', 'Tallos por planta a la semana', 0, 1000),
      p('merma', 'Merma de tallos (%)', 0, 100),
      p('precio', 'Precio por tallo (MXN)', 0, 10000, .01),
      p('costoFijo', 'Costos fijos de la semana (MXN)', 0, 100000000, .01),
      p('costoPorTallo', 'Costo variable por tallo vendido (MXN)', 0, 10000, .01),
    ],
    calculate: gerberas,
    metrics: r => [
      ['Tallos vendibles', cantidad(r.vendibles, 'tallos'), 'Por semana'],
      ['Ingresos estimados', pesos(r.ingresos), 'Por semana'],
      ['Margen estimado', pesos(r.margen), 'Después de costos'],
    ],
    details: r => [
      ['Tallos cosechados', cantidad(r.cosechados)],
      ['Tallos descartados', cantidad(r.descartados)],
      ['Costo total semanal', pesos(r.costo)],
      ['Precio mínimo por tallo', r.precioEquilibrio === null ? 'Sin tallos vendibles' : pesos(r.precioEquilibrio)],
      ['Tallos para cubrir costos', r.tallosEquilibrio === null
        ? 'Revisa el precio y el costo por tallo'
        : cantidad(r.tallosEquilibrio)],
    ],
  },
  habanero: {
    title: 'Mesa de Habanero',
    description: 'Estima cuánto puedes vender de cada corte, cuántas cajas necesitas y cuánto te queda después de costos.',
    course: 'Producción y Manejo de Chile Habanero',
    theme: 'habanero',
    example: { cosecha: 800, merma: 10, capacidadCaja: 20, precio: 42, costoLote: 16000, costoCaja: 30 },
    formula: 'Kilos vendibles = cosecha menos la merma. Margen = ingresos − costo del corte − costo de las cajas.',
    disclaimer: 'Usa datos de un mismo corte. Captura sus costos sin incluir las cajas. La última caja puede quedar incompleta.',
    fields: [
      p('cosecha', 'Peso cosechado (kg)', 0, 1000000, .001),
      p('merma', 'Merma de la cosecha (%)', 0, 100),
      p('capacidadCaja', 'Capacidad por caja (kg)', .1, 1000, .001),
      p('precio', 'Precio de venta por kg (MXN)', 0, 10000, .01),
      p('costoLote', 'Costo del corte sin cajas (MXN)', 0, 100000000, .01),
      p('costoCaja', 'Costo por caja (MXN)', 0, 10000, .01),
    ],
    calculate: habanero,
    metrics: r => [
      ['Kilos vendibles', cantidad(r.vendibles, 'kg'), 'Después de la merma'],
      ['Cajas necesarias', cantidad(r.cajas), 'Incluye la última caja parcial'],
      ['Margen estimado', pesos(r.margen), 'Después de costos'],
    ],
    details: r => [
      ['Peso descartado', cantidad(r.descartados, 'kg')],
      ['Ingresos estimados', pesos(r.ingresos)],
      ['Costo total del corte', pesos(r.costo)],
      ['Precio mínimo por kg', r.precioEquilibrio === null ? 'Sin kilos vendibles' : pesos(r.precioEquilibrio)],
    ],
  },
});

export function calcularHerramienta(slug, datos) {
  const herramienta = Object.hasOwn(herramientasAgricolas, slug) ? herramientasAgricolas[slug] : null;
  if (!herramienta || !datos) return null;
  const valores = {};
  for (const campo of herramienta.fields) {
    const entrada = datos[campo.nombre];
    if (campo.tipo === 'select') {
      if (!Object.hasOwn(campo.opciones, entrada)) return null;
      valores[campo.nombre] = entrada;
      continue;
    }
    const vacio = entrada == null || (typeof entrada === 'string' && !entrada.trim());
    const numero = typeof entrada === 'number' || typeof entrada === 'string' ? Number(entrada) : NaN;
    if (vacio && campo.opcional) {
      valores[campo.nombre] = null;
      continue;
    }
    if (vacio || !Number.isFinite(numero) || numero < campo.min || numero > campo.max ||
        (campo.step === 1 && !Number.isInteger(numero))) return null;
    valores[campo.nombre] = numero;
  }
  return herramienta.calculate(valores);
}

function nodo(etiqueta, clase, texto) {
  const elemento = document.createElement(etiqueta);
  if (clase) elemento.className = clase;
  if (texto != null) elemento.textContent = texto;
  return elemento;
}

function campoEntrada(campo) {
  const etiqueta = nodo('label', 'sa__campo');
  etiqueta.append(nodo('span', '', campo.etiqueta));
  const input = nodo(campo.tipo === 'select' ? 'select' : 'input');
  input.name = campo.nombre;
  if (campo.tipo === 'select') {
    for (const [valor, nombre] of Object.entries(campo.opciones)) {
      input.append(new Option(nombre, valor));
    }
  } else {
    input.type = 'number';
    input.inputMode = campo.step === 1 ? 'numeric' : 'decimal';
    input.min = campo.min;
    input.max = campo.max;
    input.step = campo.step;
    input.required = !campo.opcional;
    if (campo.opcional) input.placeholder = 'Opcional';
  }
  etiqueta.append(input);
  return etiqueta;
}

function fechaLocal() {
  const ahora = new Date();
  return new Date(ahora.getTime() - ahora.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
}

function fechaEnTexto(valor) {
  if (typeof valor !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(valor)) return 'Sin fecha';
  const [año, mes, dia] = valor.split('-');
  return dia + '/' + mes + '/' + año;
}

function par(dato, clase = '') {
  const bloque = nodo('div', clase);
  const valor = nodo('dd', '', dato[1]);
  if (dato[2]) valor.append(nodo('small', '', dato[2]));
  bloque.append(nodo('dt', '', dato[0]), valor);
  return bloque;
}

function compararEscenarios(escenarios) {
  const maximo = Math.max(...escenarios.map(escenario => escenario.toneladas));
  return escenarios.map(({ nombre, toneladas, viajes, margen }, indice) => {
    const ficha = nodo('div', 'sa__escenario');
    if (indice === 1) ficha.dataset.base = '';
    const datos = nodo('dl');
    datos.append(par(['Caña', cantidad(toneladas, 't')]), par(['Viajes', cantidad(viajes)]), par(['Margen', pesos(margen)]));
    const escala = nodo('span', 'sa__escala');
    escala.setAttribute('aria-hidden', 'true');
    escala.style.setProperty('--sa-avance', (maximo > 0 ? toneladas / maximo * 100 : 0) + '%');
    ficha.append(nodo('strong', '', nombre), datos, escala);
    return ficha;
  });
}

function exportarCSV(slug, filas) {
  const celda = valor => {
    const texto = String(valor ?? '');
    return '"' + (/^\s*[=@+\-]/.test(texto) && typeof valor !== 'number' ? "'" : '') + texto.replaceAll('"', '""') + '"';
  };
  const csv = filas.map(fila => fila.map(celda).join(',')).join('\r\n');
  const url = URL.createObjectURL(new Blob(['\uFEFF', csv], { type: 'text/csv;charset=utf-8' }));
  const enlace = nodo('a');
  enlace.href = url;
  enlace.download = slug + '-' + fechaLocal() + '.csv';
  document.body.append(enlace);
  enlace.click();
  enlace.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function montarHerramienta(contenedor, { slug, demo = false, cuenta, tituloPrincipal = false } = {}) {
  const herramienta = Object.hasOwn(herramientasAgricolas, slug) ? herramientasAgricolas[slug] : null;
  if (!herramienta) throw new RangeError('Herramienta desconocida');
  const clave = !demo && typeof cuenta === 'string' && cuenta.trim() ? 'sinergia:herramientas:v1:' + cuenta + ':' + slug : '';
  const eventos = new AbortController();
  const escuchar = (el, evento, accion) => el.addEventListener(evento, accion, { signal: eventos.signal });
  const lecturaInicial = leerBitacora(clave);
  let bitacora = lecturaInicial.registros;
  let pagina = 0;
  let guardando = false;
  const porPagina = 6;
  const indicesVistaRapida = {
    'cana-de-azucar': [0, 2],
    'soluciones-nutritivas': [1, 2],
    gerberas: [0, 2],
    habanero: [1, 2],
  }[slug];
  const tieneNavegacion = slug === 'biofertilizantes' || Boolean(indicesVistaRapida);
  const raiz = nodo('div', 'sa');
  raiz.dataset.tema = herramienta.theme;
  raiz.dataset.slug = slug;
  const etiquetaTitulo = tituloPrincipal ? 'h1' : 'h2';
  raiz.innerHTML = `
    <header class="sa__cabecera">
      <p class="sa__curso"></p>
      <${etiquetaTitulo} class="sa__titulo"></${etiquetaTitulo}>
      <p class="sa__intro"></p>
    </header>
    <section class="sa__vista-rapida" hidden aria-label="Navegación de la herramienta">
      <h3 hidden>Resumen del cálculo</h3>
      <dl class="sa__vista-rapida-metricas" hidden></dl>
      <div class="sa__vista-rapida-acciones">
        <button type="button" class="sa__ir-datos">Editar datos</button>
        <button type="button" class="sa__ver-resultados">Ver resultados</button>
        <button type="button" class="sa__ir-registros" hidden>Mi bitácora</button>
      </div>
    </section>
    <div class="sa__cuerpo">
      <form class="sa__form" aria-label="Datos del cálculo" tabindex="-1" novalidate>
        <div class="sa__titulo-linea">
          <h3>Datos del cálculo</h3>
          <button type="button" class="sa__ejemplo">Cargar ejemplo</button>
        </div>
        <div class="sa__campos"></div>
        <p class="sa__nota"></p>
        <p class="sa__error" role="status"></p>
        <button type="button" class="sa__ver-resultados-form">Ver resultados</button>
      </form>
      <section class="sa__salida" aria-label="Resultados del cálculo" tabindex="-1">
        <h3>Resultados</h3>
        <dl class="sa__indicadores"></dl>
        <dl class="sa__detalle"></dl>
        <section class="sa__escenarios" hidden aria-label="Comparación de escenarios">
          <h3>Escenarios de rendimiento</h3>
          <div class="sa__comparacion"></div>
        </section>
        <p class="sa__formula"></p>
        <button type="button" class="sa__volver-datos" hidden>Volver a los datos</button>
      </section>
    </div>
    <section class="sa__registros" hidden aria-label="Mi bitácora" tabindex="-1">
      <h3>Guardar en mi bitácora</h3>
      <div class="sa__registro-campos">
        <label class="sa__campo"><span>Fecha</span><input type="date" name="fecha"></label>
        <label class="sa__campo"><span>Nombre o nota</span><input name="nota" type="text" maxlength="100" placeholder="Ej. Parcela norte"></label>
      </div>
      <div class="sa__acciones">
        <button type="button" class="sa__guardar">Guardar cálculo</button>
        <button type="button" class="sa__descargar">Descargar CSV</button>
      </div>
      <p class="sa__estado" role="status"></p>
      <div class="sa__historial" hidden>
        <h3>Registros guardados</h3>
        <ul></ul>
        <nav class="sa__paginas" hidden aria-label="Páginas de la bitácora">
          <button type="button" class="sa__anterior">Anterior</button>
          <span class="sa__pagina" role="status" tabindex="-1"></span>
          <button type="button" class="sa__siguiente">Siguiente</button>
        </nav>
      </div>
    </section>`;
  const $ = selector => raiz.querySelector(selector);
  $('.sa__curso').textContent = herramienta.course;
  $('.sa__titulo').textContent = herramienta.title;
  $('.sa__intro').textContent = herramienta.description;
  $('.sa__nota').textContent = herramienta.disclaimer;
  $('.sa__formula').textContent = herramienta.formula;
  const form = $('.sa__form');
  $('.sa__campos').append(...herramienta.fields.map(campoEntrada));
  const registros = $('.sa__registros');
  registros.hidden = !clave;
  const fecha = $('[name="fecha"]');
  const nota = $('[name="nota"]');
  const estado = $('.sa__estado');
  const guardar = $('.sa__guardar');
  const descargar = $('.sa__descargar');
  const indicadores = $('.sa__indicadores');
  const detalle = $('.sa__detalle');
  const escenarios = $('.sa__escenarios');
  const botonesResultados = raiz.querySelectorAll('.sa__ver-resultados, .sa__ver-resultados-form');
  const resumen = $('.sa__vista-rapida-metricas');
  const salida = $('.sa__salida');
  const historial = $('.sa__historial');
  const paginas = $('.sa__paginas');
  const anterior = $('.sa__anterior');
  const siguiente = $('.sa__siguiente');
  const paginaActual = $('.sa__pagina');
  $('.sa__vista-rapida').hidden = !tieneNavegacion;
  $('.sa__vista-rapida h3').hidden = !indicesVistaRapida;
  resumen.hidden = !indicesVistaRapida;
  $('.sa__ir-registros').hidden = !clave;
  $('.sa__volver-datos').hidden = !tieneNavegacion;
  let resultado;
  let datos;

  function actualizar() {
    let invalido;
    datos = Object.fromEntries(herramienta.fields.map(campo => {
      const entrada = form.elements.namedItem(campo.nombre);
      const valor = entrada.value;
      if (!entrada.validity.valid) {
        invalido ||= campo;
        entrada.setAttribute('aria-invalid', 'true');
      } else {
        entrada.removeAttribute('aria-invalid');
      }
      return [campo.nombre, campo.tipo === 'number' ? (valor === '' ? null : Number(valor)) : valor];
    }));
    resultado = invalido ? null : calcularHerramienta(slug, datos);
    guardar.disabled = !resultado || guardando;
    descargar.disabled = !resultado;
    for (const boton of botonesResultados) boton.disabled = !resultado;
    $('.sa__error').textContent = resultado ? '' :
      (invalido ? 'Revisa el campo «' + invalido.etiqueta + '».' : 'Revisa los campos de datos.');
    const metricas = resultado ? herramienta.metrics(resultado, datos) : [['Cálculo pendiente', '—']];
    indicadores.replaceChildren(...metricas.map(dato => par(dato, 'sa__indicador')));
    if (indicesVistaRapida) {
      const visibles = resultado ? indicesVistaRapida.map(indice => metricas[indice]) : metricas;
      resumen.replaceChildren(...visibles.map(dato => par(dato.slice(0, 2), 'sa__indicador')));
    }
    detalle.replaceChildren(...(resultado ? herramienta.details(resultado, datos).map(dato => par(dato)) : []));
    escenarios.hidden = !resultado?.escenarios;
    $('.sa__comparacion').replaceChildren(...(resultado?.escenarios ? compararEscenarios(resultado.escenarios) : []));
  }

  function cargar(valores, fechaRegistro = fechaLocal(), notaRegistro = '') {
    for (const campo of herramienta.fields) {
      const valor = valores[campo.nombre];
      form.elements.namedItem(campo.nombre).value = typeof valor === 'string' || typeof valor === 'number' ? valor : '';
    }
    fecha.value = typeof fechaRegistro === 'string' ? fechaRegistro : fechaLocal();
    nota.value = typeof notaRegistro === 'string' ? notaRegistro : '';
    actualizar();
  }

  function registrosLegibles() {
    return bitacora.filter(registro => registro?.datos && typeof registro.datos === 'object' && !Array.isArray(registro.datos));
  }

  function irA(elemento) {
    elemento.scrollIntoView({ block: 'start' });
    elemento.focus({ preventScroll: true });
  }

  function mostrarRegistros() {
    const legibles = registrosLegibles();
    const totalPaginas = Math.max(1, Math.ceil(legibles.length / porPagina));
    pagina = Math.min(pagina, totalPaginas - 1);
    historial.hidden = legibles.length === 0;
    paginas.hidden = totalPaginas < 2;
    anterior.disabled = pagina === 0;
    siguiente.disabled = pagina === totalPaginas - 1;
    const inicio = pagina * porPagina;
    paginaActual.textContent = legibles.length
      ? (inicio + 1) + '–' + Math.min(inicio + porPagina, legibles.length) + ' de ' + legibles.length
      : '';
    $('.sa__historial ul').replaceChildren(...legibles.slice(inicio, inicio + porPagina).map(registro => {
      const item = nodo('li');
      const boton = nodo('button', 'sa__registro');
      boton.type = 'button';
      const titulo = typeof registro.nota === 'string' && registro.nota.trim() ? registro.nota : herramienta.title;
      const dia = fechaEnTexto(registro.fecha);
      const registroFecha = dia === 'Sin fecha' ? nodo('span', '', dia) : nodo('time', '', dia);
      if (registroFecha.tagName === 'TIME') registroFecha.dateTime = registro.fecha;
      boton.append(nodo('strong', '', titulo), registroFecha, nodo('span', '', 'Abrir'));
      boton.addEventListener('click', () => {
        cargar(registro.datos, registro.fecha, registro.nota);
        estado.textContent = 'Registro abierto.';
        irA(form);
      });
      item.append(boton);
      return item;
    }));
  }

  escuchar(form, 'input', () => {
    estado.textContent = '';
    actualizar();
  });
  escuchar(form, 'submit', evento => {
    evento.preventDefault();
    actualizar();
  });
  escuchar($('.sa__ejemplo'), 'click', () => {
    cargar(herramienta.example);
    estado.textContent = 'Ejemplo cargado.';
    form.querySelector('input,select').focus();
  });
  for (const boton of botonesResultados) escuchar(boton, 'click', () => irA(salida));
  escuchar($('.sa__ir-datos'), 'click', () => irA(form));
  escuchar($('.sa__volver-datos'), 'click', () => irA(form));
  if (clave) {
    escuchar($('.sa__ir-registros'), 'click', () => irA(registros));
    escuchar(anterior, 'click', () => {
      pagina -= 1;
      mostrarRegistros();
      if (anterior.disabled) paginaActual.focus({ preventScroll: true });
    });
    escuchar(siguiente, 'click', () => {
      pagina += 1;
      mostrarRegistros();
      if (siguiente.disabled) paginaActual.focus({ preventScroll: true });
    });
    escuchar(window, 'storage', evento => {
      if (evento.key !== clave && evento.key !== null) return;
      const lectura = leerBitacora(clave);
      if (!lectura.disponible) return;
      bitacora = lectura.registros;
      mostrarRegistros();
    });
    escuchar(registros, 'input', () => { estado.textContent = ''; });
    escuchar(guardar, 'click', async () => {
      if (!resultado || guardando) return;
      const registro = { datos, fecha: fecha.value || fechaLocal(), nota: nota.value.trim() };
      guardando = true;
      guardar.disabled = true;
      try {
        bitacora = await guardarRegistro(clave, registro);
        if (eventos.signal.aborted) return;
        pagina = 0;
        mostrarRegistros();
        estado.textContent = 'Cálculo guardado en este navegador.';
      } catch {
        if (eventos.signal.aborted) return;
        estado.textContent = 'No se pudo guardar. Los registros existentes se conservaron.';
      } finally {
        guardando = false;
        guardar.disabled = !resultado;
      }
    });
    escuchar(descargar, 'click', () => {
      if (!resultado) return;
      const campos = herramienta.fields.map(({ nombre, etiqueta }) => [etiqueta, datos[nombre]]);
      const valores = [...herramienta.metrics(resultado, datos), ...herramienta.details(resultado, datos)];
      const filas = [[herramienta.title], ['Fecha', fecha.value], ['Nota', nota.value.trim()], ...campos, [], ...valores];
      for (const e of resultado.escenarios || []) filas.push([e.nombre, e.toneladas, e.viajes, e.margen]);
      exportarCSV(slug, filas);
    });
  }
  const legibles = registrosLegibles();
  const ultimo = legibles[0];
  cargar(ultimo?.datos || herramienta.example, ultimo?.fecha, ultimo?.nota);
  mostrarRegistros();
  if (!lecturaInicial.disponible) estado.textContent = 'No se pudo leer la bitácora guardada en este navegador.';
  contenedor.replaceChildren(raiz);
  return () => {
    eventos.abort();
    raiz.remove();
  };
}
