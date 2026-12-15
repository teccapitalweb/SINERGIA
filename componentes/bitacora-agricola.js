function leerRegistros(almacen, clave) {
  const contenido = almacen.getItem(clave);
  if (contenido === null) return [];
  const registros = JSON.parse(contenido);
  if (!Array.isArray(registros)) throw new TypeError('Formato de bitácora desconocido');
  return registros;
}

export function leerBitacora(clave, almacen) {
  if (!clave) return { registros: [], disponible: true };
  try {
    return { registros: leerRegistros(almacen ?? globalThis.localStorage, clave), disponible: true };
  } catch {
    return { registros: [], disponible: false };
  }
}

export function guardarRegistro(clave, registro, almacen, bloqueos = globalThis.navigator?.locks) {
  const anexar = () => {
    if (!clave) throw new TypeError('La bitácora requiere una cuenta');
    const destino = almacen ?? globalThis.localStorage;
    const existentes = leerRegistros(destino, clave);
    const firma = JSON.stringify(registro);
    if (existentes.some(item => JSON.stringify(item) === firma)) return existentes;
    const registros = [registro, ...existentes];
    destino.setItem(clave, JSON.stringify(registros));
    return registros;
  };

  return bloqueos?.request
    ? bloqueos.request(clave, anexar)
    : Promise.resolve().then(anexar);
}
