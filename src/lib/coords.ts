export interface LatLon {
  lat: number
  lon: number
}

export function isValidLatLon(lat: number, lon: number): boolean {
  return Number.isFinite(lat) && Number.isFinite(lon) && Math.abs(lat) <= 90 && Math.abs(lon) <= 180
}

const NUM = '([+-]?\\d+(?:\\.\\d+)?)'
const PAIR = new RegExp(`^\\s*${NUM}\\s*(?:,|;|\\s)\\s*${NUM}\\s*$`)

/** Parses "lat, lon" (comma, semicolon or whitespace separated). Returns null if malformed or out of range. */
export function parseCoords(input: string): LatLon | null {
  const m = PAIR.exec(input)
  if (!m) return null
  const lat = Number(m[1])
  const lon = Number(m[2])
  return isValidLatLon(lat, lon) ? { lat, lon } : null
}
