export default {
  app: { title: 'Sun & Shade Map Explorer' },
  search: {
    label: 'Buscar un lugar',
    placeholder: 'Ej.: Plaza de Armas, Santiago',
    none: 'Sin resultados',
    errorNetwork: 'No se pudo conectar con el buscador. Revisa tu conexión e inténtalo de nuevo.',
    errorServer:
      'El buscador no pudo procesar la búsqueda. Prueba con otro texto o inténtalo más tarde.',
    loading: 'Buscando…',
  },
  coords: {
    label: 'Coordenadas',
    placeholder: 'lat, lon (40.758, -73.985)',
    go: 'Ir',
    invalid:
      'Formato no válido. Usa "lat, lon" con latitud entre −90 y 90 y longitud entre −180 y 180.',
  },
  places: {
    title: 'Lugares',
    nyc: 'Nueva York (Midtown)',
    barcelona: 'Barcelona (Eixample)',
    santiago: 'Santiago (Sanhattan)',
    dubai: 'Dubái (Downtown)',
    minneapolis: 'Minneapolis (centro)',
  },
  map: {
    useCenter: 'Usar el centro del mapa',
    hint: 'Mantén pulsado en el mapa para elegir un punto.',
    marker: 'Lugar elegido',
  },
  panel: { expand: 'Mostrar panel', collapse: 'Ocultar panel' },
  lang: { label: 'Idioma' },
}
