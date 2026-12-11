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
  time: {
    title: 'Fecha y hora',
    date: 'Fecha',
    hour: 'Hora local',
    play: 'Reproducir el día',
    pause: 'Pausar',
  },
  sun: {
    azimuth: 'Azimut',
    altitude: 'Altitud',
    sunrise: 'Amanecer',
    sunset: 'Atardecer',
    zone: 'Hora local del lugar: {tz} ({offset})',
  },
  shadows: {
    night: 'El sol está bajo el horizonte: no hay sombras a esta hora.',
    lowzoom: 'Acerca el mapa (zoom 14 o más) para calcular las sombras.',
    error: 'No se pudieron calcular las sombras. Mueve el mapa para reintentar.',
    computing: 'Calculando sombras…',
    stats: 'Sombras de {n} edificios ({ms} ms)',
  },
  panel: { expand: 'Mostrar panel', collapse: 'Ocultar panel' },
  lang: { label: 'Idioma' },
}
