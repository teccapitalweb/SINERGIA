const assert = require('node:assert/strict');
const test = require('node:test');
const modulo = import('../componentes/bitacora-agricola.js');

const clave = 'sinergia:herramientas:v1:cuenta-ficticia:curso-prueba';
const registro = (nota, valor = 0) => ({ datos: { valor }, nota, fecha: '2026-12-15' });

function memoria(estado = new Map()) {
  return {
    getItem: llave => estado.get(llave) ?? null,
    setItem: (llave, valor) => estado.set(llave, valor),
  };
}

test('conserva la estructura original, los valores en cero y todo el historial', async () => {
  const { guardarRegistro, leerBitacora } = await modulo;
  const antiguos = Array.from({ length: 21 }, (_, i) => ({ ...registro('Registro ' + i), version: 'original' }));
  antiguos.push(null, { tipo: 'registro histórico de formato distinto' });
  const almacen = memoria(new Map([[clave, JSON.stringify(antiguos)]]));
  assert.deepEqual(leerBitacora(clave, almacen), { registros: antiguos, disponible: true });
  const nuevo = registro('Registro actual');
  assert.deepEqual(await guardarRegistro(clave, nuevo, almacen, null), [nuevo, ...antiguos]);
  assert.deepEqual(JSON.parse(almacen.getItem(clave)), [nuevo, ...antiguos]);
});

test('agrega cambios de dos pestañas sin sobrescribir su historial reciente', async () => {
  const { guardarRegistro } = await modulo;
  const compartido = new Map([[clave, JSON.stringify([registro('Anterior')])]]);
  const primeraPestana = memoria(compartido);
  const segundaPestana = memoria(compartido);
  let cola = Promise.resolve();
  const nombres = [];
  const bloqueos = {
    request: (nombre, escribir) => {
      nombres.push(nombre);
      const pendiente = cola.then(escribir);
      cola = pendiente.catch(() => {});
      return pendiente;
    },
  };
  await Promise.all([
    guardarRegistro(clave, registro('Primero'), primeraPestana, bloqueos),
    guardarRegistro(clave, registro('Segundo'), segundaPestana, bloqueos),
  ]);
  assert.deepEqual(nombres, [clave, clave]);
  assert.deepEqual(JSON.parse(primeraPestana.getItem(clave)).map(item => item.nota), ['Segundo', 'Primero', 'Anterior']);
});

test('un historial ilegible o de otro formato no se pisa con un guardado nuevo', async () => {
  const { guardarRegistro, leerBitacora } = await modulo;
  for (const contenido of ['JSON inválido', '{"datos":[1,2,3]}', 'null']) {
    const almacen = memoria(new Map([[clave, contenido]]));
    assert.deepEqual(leerBitacora(clave, almacen), { registros: [], disponible: false });
    await assert.rejects(guardarRegistro(clave, registro('Intento'), almacen, null));
    assert.equal(almacen.getItem(clave), contenido);
  }
});

test('un registro idéntico mantiene el orden y no reescribe el original', async () => {
  const { guardarRegistro } = await modulo;
  const lista = [registro('Dos'), registro('Uno')];
  const original = JSON.stringify(lista, null, 2);
  const almacen = memoria(new Map([[clave, original]]));
  assert.deepEqual(await guardarRegistro(clave, lista[1], almacen, null), lista);
  assert.equal(almacen.getItem(clave), original);
});
