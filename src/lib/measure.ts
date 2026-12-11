import area from '@turf/area'
import length from '@turf/length'
import { lineString, polygon } from '@turf/helpers'

type LngLat = [number, number]

export function pathLengthMeters(pts: LngLat[]): number {
  return pts.length < 2 ? 0 : length(lineString(pts), { units: 'meters' })
}

/** Geodesic area in m² of the polygon through the points (needs at least 3). */
export function polygonAreaM2(pts: LngLat[]): number {
  return pts.length < 3 ? 0 : area(polygon([[...pts, pts[0]!]]))
}

export function formatDistance(m: number, lang: string): string {
  const nf = (d: number) => new Intl.NumberFormat(lang, { maximumFractionDigits: d }).format
  return m >= 1000 ? `${nf(2)(m / 1000)} km` : `${nf(1)(m)} m`
}

export function formatArea(m2: number, lang: string): string {
  const nf = (d: number) => new Intl.NumberFormat(lang, { maximumFractionDigits: d }).format
  return `${nf(0)(m2)} m² (${nf(2)(m2 / 10_000)} ha)`
}
