const R = 6_371_008.8

/** Great-circle distance in metres between two lng/lat points. */
export function haversine(a: [number, number], b: [number, number]): number {
  const rad = Math.PI / 180
  const dLat = (b[1] - a[1]) * rad
  const dLon = (b[0] - a[0]) * rad
  const h =
    Math.sin(dLat / 2) ** 2 + Math.cos(a[1] * rad) * Math.cos(b[1] * rad) * Math.sin(dLon / 2) ** 2
  return 2 * R * Math.asin(Math.sqrt(h))
}

/** Beyond this, an animated flight takes too long (tiles for every km in between); jump instead. */
export const JUMP_DISTANCE_M = 200_000
export const MAX_FLIGHT_MS = 3000
