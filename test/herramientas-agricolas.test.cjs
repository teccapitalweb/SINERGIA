const test = require('node:test');
const assert = require('node:assert/strict');
const modulo = import('../componentes/herramientas-agricolas.js');

async function calcular(slug, cambios = {}) {
  const { herramientasAgricolas, calcularHerramienta } = await modulo;
  return calcularHerramienta(slug, { ...herramientasAgricolas[slug].example, ...cambios });
}

test('Bitácora usa la dosis capturada para evaluar existencias, faltantes y costos', async () => {
  const ejemplo = await calcular('biofertilizantes');
  assert.deepEqual(ejemplo, {
    requerido: 12, faltante: 0, sobrante: 18, cobertura: 100, costoAplicacion: 1440, costoCompra: 0,
  });
  const compra = await calcular('biofertilizantes', { unidad: 'kg', inventario: 9, costo: 210 });
  assert.deepEqual(compra, {
    requerido: 12, faltante: 3, sobrante: 0, cobertura: 75, costoAplicacion: 2520, costoCompra: 630,
  });
  assert.equal(await calcular('biofertilizantes', { dosis: '' }), null);
  assert.equal(await calcular('biofertilizantes', { unidad: 'g' }), null);
  assert.equal(await calcular('biofertilizantes', { inventario: -5 }), null);
});

test('Bitácora trata inventario de 0.3 y demanda de 3 × 0.1 como saldo exacto', async () => {
  const exacto = await calcular('biofertilizantes', { area: 3, dosis: .1, inventario: .3 });
  assert.equal(exacto.faltante, 0);
  assert.equal(exacto.sobrante, 0);
  assert.equal(exacto.costoCompra, 0);
});

test('Zafra compara producción, viajes redondeados hacia arriba y margen', async () => {
  const r = await calcular('cana-de-azucar');
  assert.deepEqual(r.escenarios.map(caso => caso.toneladas), [153, 180, 207]);
  assert.deepEqual(r.escenarios.map(caso => caso.viajes), [6, 7, 8]);
  assert.equal(r.base.costo, 140200);
  assert.equal(r.base.margen, 39800);
  assert.equal(r.precioEquilibrio, 140200 / 180);
});

test('Zafra evita viajes sin cosecha, costo de flete duplicado y división por cero', async () => {
  const vacio = await calcular('cana-de-azucar', { rendimiento: 0 });
  assert.equal(vacio.base.viajes, 0);
  assert.equal(vacio.base.costo, 108000);
  assert.equal(vacio.precioEquilibrio, null);
  const exacto = await calcular('cana-de-azucar', { rendimiento: .1, capacidad: .3, variacion: 0 });
  assert.equal(exacto.base.viajes, 1);
  assert.equal(await calcular('cana-de-azucar', { capacidad: 0 }), null);
});

test('Mesa de Riego convierte minutos a horas y litros semanales a m³', async () => {
  const ejemplo = await calcular('soluciones-nutritivas');
  assert.deepEqual(ejemplo, { litrosPorEmisor: 2, litros: 240, litrosSemana: 1680, costoSemana: 36.96, masaNutriente: 36 });
  const medioRiego = await calcular('soluciones-nutritivas', { minutos: 30, ph: '', ce: null, frecuencia: 3 });
  assert.equal(medioRiego.litros, 120);
  assert.equal(medioRiego.litrosSemana, 360);
  assert.equal(medioRiego.costoSemana, 7.92);
  assert.equal(await calcular('soluciones-nutritivas', { ph: 15 }), null);
  assert.equal(await calcular('soluciones-nutritivas', { emisores: 3.5 }), null);
});

test('Mesa de Riego convierte mg/L a gramos por riego y admite registros sin esa concentración', async () => {
  const medioRiego = await calcular('soluciones-nutritivas', { minutos: 30, concentracion: 150 });
  assert.equal(medioRiego.masaNutriente, 18);
  assert.equal((await calcular('soluciones-nutritivas', { concentracion: '' })).masaNutriente, null);
  assert.equal((await calcular('soluciones-nutritivas', { concentracion: undefined })).masaNutriente, null);
  assert.equal((await calcular('soluciones-nutritivas', { concentracion: 0 })).masaNutriente, 0);
  assert.equal(await calcular('soluciones-nutritivas', { concentracion: -2 }), null);
});

test('Mesa de Gerberas proyecta tallos vendibles, ingresos, costos y equilibrio de la semana', async () => {
  const r = await calcular('gerberas');
  assert.deepEqual(r, {
    cosechados: 400, vendibles: 360, descartados: 40,
    ingresos: 2880, costo: 2000, margen: 880, precioEquilibrio: 5.56, tallosEquilibrio: 200,
  });
  const exacto = await calcular('gerberas', { plantas: 100, tallosPorPlanta: .29, merma: 0 });
  assert.equal(exacto.vendibles, 29);
});

test('Mesa de Gerberas admite merma total, costos superiores al precio y rechaza datos inválidos', async () => {
  const sinVenta = await calcular('gerberas', { merma: 100 });
  assert.equal(sinVenta.vendibles, 0);
  assert.equal(sinVenta.margen, -1100);
  assert.equal(sinVenta.precioEquilibrio, null);
  const perdida = await calcular('gerberas', { precio: 2.49, costoPorTallo: 2.50 });
  assert.equal(perdida.margen, -1103.60);
  assert.equal(perdida.tallosEquilibrio, null);
  assert.equal(await calcular('gerberas', { merma: 110 }), null);
  assert.equal(await calcular('gerberas', { plantas: 2.5 }), null);
  assert.equal(await calcular('gerberas', { tallosPorPlanta: '' }), null);
});

test('Mesa de Habanero calcula peso vendible, cajas, margen y precio mínimo por corte', async () => {
  const r = await calcular('habanero');
  assert.deepEqual(r, {
    vendibles: 720, descartados: 80, cajas: 36,
    ingresos: 30240, costo: 17080, margen: 13160, precioEquilibrio: 23.73,
  });
  const ajuste = await calcular('habanero', { cosecha: 800.5 });
  assert.equal(ajuste.vendibles, 720.45);
  assert.equal(ajuste.cajas, 37);
  assert.equal(ajuste.costo, 17110);
  const cajasExactas = await calcular('habanero', { cosecha: .9, merma: 0, capacidadCaja: .3 });
  assert.equal(cajasExactas.cajas, 3);
});

test('Mesa de Habanero conserva el costo del corte sin venta y rechaza datos inválidos', async () => {
  const r = await calcular('habanero', { merma: 100 });
  assert.deepEqual(r, {
    vendibles: 0, descartados: 800, cajas: 0,
    ingresos: 0, costo: 16000, margen: -16000, precioEquilibrio: null,
  });
  assert.equal((await calcular('habanero', { cosecha: 0 })).cajas, 0);
  assert.equal(await calcular('habanero', { capacidadCaja: 0 }), null);
  assert.equal(await calcular('habanero', { merma: -1 }), null);
  assert.equal(await calcular('habanero', { costoCaja: '' }), null);
});
