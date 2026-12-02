const perfiles = Object.freeze({
  biofertilizantes: {
    nombre: 'Lola Raíz',
    imagen: '/campus/portadas/asistentes/lola-raiz.webp',
    tema: 'raiz',
    herramienta: 'Bitácora de Aplicación',
    resumen: 'Calcula la cantidad y el costo de una aplicación por parcela.',
    saludo: 'Te ayudo a interpretar unidades de la etiqueta, calcular cantidades y llevar el registro de cada aplicación.',
    preguntas: ['¿Qué datos anoto en mi bitácora?', 'Si la etiqueta indica 2 L/ha y tengo 3 ha, ¿cuánto producto necesito?', '¿Cómo calculo el costo por hectárea?']
  },
  'cana-de-azucar': {
    nombre: 'Mateo Zafra',
    imagen: '/campus/portadas/asistentes/mateo-zafra.webp',
    tema: 'zafra',
    herramienta: 'Planificador de Zafra',
    resumen: 'Compara toneladas, viajes y costos de cosecha.',
    saludo: 'Te ayudo a proyectar toneladas, organizar el traslado y comparar costos de zafra.',
    preguntas: ['¿Qué significa el rendimiento en t/ha?', 'Si cosecho 90 t y cada camión carga 18 t, ¿cuántos viajes necesito?', '¿Cómo calculo el costo real por tonelada?']
  },
  'soluciones-nutritivas': {
    nombre: 'Nuri Riego',
    imagen: '/campus/portadas/asistentes/nuri-riego.webp',
    tema: 'riego',
    herramienta: 'Mesa de Riego',
    resumen: 'Calcula el volumen de riego y registra pH y conductividad.',
    saludo: 'Te ayudo a revisar caudales, convertir unidades y entender tus mediciones de pH y conductividad.',
    preguntas: ['¿Qué diferencia hay entre pH y conductividad?', 'Con 500 goteros de 2 L/h y 30 minutos, ¿cuántos litros aplico?', '¿Cómo registro el agua de entrada y el drenaje?']
  }
});

export function asistenteDelCurso(slug) {
  return Object.hasOwn(perfiles, slug) ? perfiles[slug] : null;
}
