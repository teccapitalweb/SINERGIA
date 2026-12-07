const test = require('node:test');
const assert = require('node:assert/strict');
const modulo = import('../componentes/calculos-soluciones-nutritivas.js');

test('Escala la receta completa en la misma proporción sin convertir g y mL', async () => {
  const { escalarReceta } = await modulo;
  const receta = {
    volumenBase: 100,
    volumenFinal: 250,
    insumos: [{ nombre: 'Insumo A', unidad: 'g', cantidad: 24 }, { nombre: 'Insumo B', unidad: 'mL', cantidad: 8 }],
  };
  assert.deepEqual(escalarReceta(receta), {
    factor: 2.5,
    insumos: [{ nombre: 'Insumo A', unidad: 'g', cantidad: 60 }, { nombre: 'Insumo B', unidad: 'mL', cantidad: 20 }],
  });
  assert.equal(receta.insumos[0].cantidad, 24);
});

test('Reduce la receta usando decimales con coma o punto sin redondear su resultado', async () => {
  const { escalarReceta } = await modulo;
  const resultado = escalarReceta({
    volumenBase: '6,5',
    volumenFinal: ' 0.875 ',
    insumos: [{ nombre: ' Insumo A ', unidad: 'g', cantidad: '0,00123456789' }],
  });
  assert.equal(resultado.factor, 0.875 / 6.5);
  assert.deepEqual(resultado.insumos[0], {
    nombre: 'Insumo A', unidad: 'g', cantidad: 0.00123456789 * (0.875 / 6.5),
  });
});

test('Rechaza volúmenes, cantidades, unidades y listas inválidos al escalar', async () => {
  const { escalarReceta } = await modulo;
  const insumo = { nombre: 'Insumo A', unidad: 'g', cantidad: 2 };
  const receta = { volumenBase: 100, volumenFinal: 100, insumos: [insumo] };
  for (const volumen of [0, -1, '', '1,000.5', '1.000,5', '1,000,000', '1e3', true, Infinity, 1_000_000_001]) {
    assert.equal(escalarReceta({ ...receta, volumenBase: volumen }), null);
    assert.equal(escalarReceta({ ...receta, volumenFinal: volumen }), null);
  }
  for (const cambios of [{ unidad: 'L' }, { unidad: 'kg' }, { cantidad: 0 }, { cantidad: '' }, { nombre: '  ' }, { nombre: 'x'.repeat(121) }]) {
    assert.equal(escalarReceta({ ...receta, insumos: [{ ...insumo, ...cambios }] }), null);
  }
  assert.equal(escalarReceta({ ...receta, insumos: [] }), null);
  assert.equal(escalarReceta({ ...receta, insumos: Array(21).fill(insumo) }), null);
  assert.equal(escalarReceta({ ...receta, volumenBase: Number.MIN_VALUE }), null);
  assert.equal(escalarReceta(null), null);
});

test('Descuenta el aporte del agua y convierte mg/L × litros en gramos del elemento y del producto', async () => {
  const { calcularAporte } = await modulo;
  assert.deepEqual(calcularAporte({ volumenFinal: 250, objetivo: 120, aporteAgua: 20, porcentaje: 25 }), {
    diferencia: 100, masaElementoG: 25, masaProductoG: 100, excedente: 0,
  });
  assert.deepEqual(calcularAporte({ volumenFinal: '100,5', objetivo: '0.0025', aporteAgua: 0, porcentaje: '100' }), {
    diferencia: 0.0025, masaElementoG: 0.0025 * 100.5 / 1000, masaProductoG: 0.0025 * 100.5 / 1000, excedente: 0,
  });
});

test('No calcula una dosis positiva cuando el agua ya alcanza o supera el objetivo', async () => {
  const { calcularAporte } = await modulo;
  const base = { volumenFinal: '1.5', objetivo: '0,125', aporteAgua: '0.5', porcentaje: '2,75' };
  assert.deepEqual(calcularAporte(base), { diferencia: 0, masaElementoG: 0, masaProductoG: 0, excedente: 0.375 });
  assert.deepEqual(calcularAporte({ ...base, aporteAgua: '0,125' }), { diferencia: 0, masaElementoG: 0, masaProductoG: 0, excedente: 0 });
});

test('Rechaza porcentajes, concentraciones y entradas vacías o desbordadas de aporte', async () => {
  const { calcularAporte } = await modulo;
  const base = { volumenFinal: 200, objetivo: 100, aporteAgua: 0, porcentaje: 25 };
  for (const porcentaje of [0, -1, 100.01, '', '10%', NaN, Number.MIN_VALUE]) {
    assert.equal(calcularAporte({ ...base, porcentaje }), null);
  }
  assert.equal(calcularAporte({ ...base, aporteAgua: '' }), null);
  assert.equal(calcularAporte({ ...base, aporteAgua: -5 }), null);
  assert.equal(calcularAporte({ ...base, objetivo: null }), null);
  assert.equal(calcularAporte({ ...base, objetivo: -1 }), null);
  assert.equal(calcularAporte({ ...base, volumenFinal: 0 }), null);
  assert.equal(calcularAporte({ ...base, volumenFinal: Number.MIN_VALUE }), null);
  assert.equal(calcularAporte(undefined), null);
});
