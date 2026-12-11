export default {
  app: { title: 'Sun & Shade Map Explorer' },
  search: {
    label: 'Search for a place',
    placeholder: 'E.g. Plaza de Armas, Santiago',
    none: 'No results',
    errorNetwork: 'Could not reach the search service. Check your connection and try again.',
    errorServer:
      'The search service could not handle this query. Try different text or retry later.',
    loading: 'Searching…',
  },
  coords: {
    label: 'Coordinates',
    placeholder: 'lat, lon (40.758, -73.985)',
    go: 'Go',
    invalid: 'Invalid format. Use "lat, lon" with latitude −90 to 90 and longitude −180 to 180.',
  },
  places: {
    title: 'Places',
    nyc: 'New York (Midtown)',
    barcelona: 'Barcelona (Eixample)',
    santiago: 'Santiago (Sanhattan)',
    dubai: 'Dubai (Downtown)',
    minneapolis: 'Minneapolis (downtown)',
  },
  map: {
    useCenter: 'Use map centre',
    hint: 'Long-press the map to pick a point.',
    marker: 'Chosen place',
  },
  time: {
    title: 'Date and time',
    date: 'Date',
    hour: 'Local time',
    play: 'Play the day',
    pause: 'Pause',
  },
  sun: {
    azimuth: 'Azimuth',
    altitude: 'Altitude',
    sunrise: 'Sunrise',
    sunset: 'Sunset',
    zone: 'Local time at the place: {tz} ({offset})',
  },
  shadows: {
    night: 'The sun is below the horizon: there are no shadows at this time.',
    lowzoom: 'Zoom in (14 or more) to compute shadows.',
    error: 'Shadows could not be computed. Move the map to retry.',
    computing: 'Computing shadows…',
    stats: 'Shadows of {n} buildings ({ms} ms)',
  },
  panel: { expand: 'Show panel', collapse: 'Hide panel' },
  lang: { label: 'Language' },
}
