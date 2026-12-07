const maxEntrada = 1_000_000_000;
const maxInsumos = 20;
const decimal = /^(?:\d+(?:[.,]\d+)?|[.,]\d+)$/;

function numero(entrada) {
  if (typeof entrada === 'string') {
    const texto = entrada.trim();
    if (!decimal.test(texto)) return null;
    entrada = Number(texto.replace(',', '.'));
  }
  return Number.isFinite(entrada) && entrada >= 0 && entrada <= maxEntrada ? entrada : null;
}

export function escalarReceta(datos) {
  const volumenBase = numero(datos?.volumenBase);
  const volumenFinal = numero(datos?.volumenFinal);
  const insumos = datos?.insumos;
  if (volumenBase === null || volumenBase === 0 || volumenFinal === null || volumenFinal === 0 ||
      !Array.isArray(insumos) || insumos.length === 0 || insumos.length > maxInsumos) return null;

  const factor = volumenFinal / volumenBase;
  if (!Number.isFinite(factor) || factor === 0) return null;

  const escalados = [];
  for (const insumo of insumos) {
    const nombre = typeof insumo?.nombre === 'string' ? insumo.nombre.trim() : '';
    const unidad = insumo?.unidad;
    const cantidad = numero(insumo?.cantidad);
    if (!nombre || nombre.length > 120 || (unidad !== 'g' && unidad !== 'mL') || cantidad === null || cantidad === 0) return null;

    const escalada = cantidad * factor;
    if (!Number.isFinite(escalada) || escalada === 0) return null;
    escalados.push({ nombre, unidad, cantidad: escalada });
  }
  return { factor, insumos: escalados };
}

export function calcularAporte(datos) {
  const volumenFinal = numero(datos?.volumenFinal);
  const objetivo = numero(datos?.objetivo);
  const aporteAgua = numero(datos?.aporteAgua);
  const porcentaje = numero(datos?.porcentaje);
  if (volumenFinal === null || volumenFinal === 0 || objetivo === null || aporteAgua === null ||
      porcentaje === null || porcentaje === 0 || porcentaje > 100) return null;

  // Objetivo y aporte del agua se expresan en mg/L del mismo elemento.
  const diferencia = Math.max(0, objetivo - aporteAgua);
  const excedente = Math.max(0, aporteAgua - objetivo);
  const masaElementoG = diferencia * volumenFinal / 1000;
  const masaProductoG = masaElementoG * 100 / porcentaje;
  if (!Number.isFinite(masaProductoG) || (diferencia > 0 && masaElementoG === 0)) return null;

  return { diferencia, masaElementoG, masaProductoG, excedente };
}
