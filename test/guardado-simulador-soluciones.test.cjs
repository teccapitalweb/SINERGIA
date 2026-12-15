const test = require('node:test');
const assert = require('node:assert/strict');
const modulo = import('../componentes/simulador-soluciones.js');

const clave = 'sinergia:soluciones:v1:qa%2Fsimulador';
const anterior = {
  nombre: 'Registro anterior', cultivo: '', etapa: '',
  volumenBase: '4,25', volumenFinal: '3',
  insumos: [{ nombre: 'Etiqueta A', cantidad: '0,5', unidad: 'mL' }]
};

function almacenCon(bruto) {
  const registros = new Map(bruto === null ? [] : [[clave, bruto]]);
  return {
    getItem: clave => registros.get(clave) ?? null,
    setItem: (clave, dato) => registros.set(clave, dato)
  };
}

test('abre una receta de la versión anterior conservando los datos y el formato', async () => {
  const { leerRecetaGuardada, guardarRecetaLocal } = await modulo;
  const bruto = JSON.stringify(anterior);
  const almacen = almacenCon(bruto);
  const revision = leerRecetaGuardada(almacen, clave);
  assert.equal(revision.estado, 'guardada');
  assert.deepEqual(revision.receta, anterior);
  assert.equal(almacen.getItem(clave), bruto);

  const editada = { ...revision.receta, nombre: 'Nota actualizada' };
  const respuesta = guardarRecetaLocal(almacen, clave, revision, editada);
  assert.equal(respuesta.estado, 'guardada');
  assert.deepEqual(JSON.parse(almacen.getItem(clave)), editada);
});

test('otra pestaña no puede sobrescribir una receta guardada después de abrir su formulario', async () => {
  const { leerRecetaGuardada, guardarRecetaLocal } = await modulo;
  const almacen = almacenCon(JSON.stringify(anterior));
  const revisionA = leerRecetaGuardada(almacen, clave);
  const revisionB = leerRecetaGuardada(almacen, clave);
  const reciente = { ...anterior, nombre: 'Guardado posterior' };
  assert.equal(guardarRecetaLocal(almacen, clave, revisionB, reciente).estado, 'guardada');
  assert.equal(guardarRecetaLocal(almacen, clave, revisionA, anterior).estado, 'conflicto');
  assert.deepEqual(leerRecetaGuardada(almacen, clave).receta, reciente);
});

test('una receta ilegible no se reemplaza por datos nuevos', async () => {
  const { leerRecetaGuardada, guardarRecetaLocal } = await modulo;
  const almacen = almacenCon('datos anteriores ilegibles');
  const estado = leerRecetaGuardada(almacen, clave);
  assert.equal(estado.estado, 'ilegible');
  assert.equal(guardarRecetaLocal(almacen, clave, estado, anterior).estado, 'ilegible');
  assert.equal(almacen.getItem(clave), 'datos anteriores ilegibles');
});
