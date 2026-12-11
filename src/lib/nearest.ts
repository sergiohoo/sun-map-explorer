import booleanPointInPolygon from '@turf/boolean-point-in-polygon'
import { multiLineString, multiPolygon, point } from '@turf/helpers'
import nearestPointOnLine from '@turf/nearest-point-on-line'

export interface NearestShadow {
  /** Metres from the start to the closest shadow edge (0 when already in shadow). */
  distance: number
  /** Closest point on the shadow boundary, [lon, lat]. */
  target: [number, number]
  inShadow: boolean
}

/** Closest shadow to `from` ([lon, lat]) among MultiPolygon coordinates; null if there are none. */
export function nearestShadow(
  shadows: number[][][][],
  from: [number, number],
): NearestShadow | null {
  if (shadows.length === 0) return null
  const p = point(from)
  const mp = multiPolygon(shadows as never)
  if (booleanPointInPolygon(p, mp)) return { distance: 0, target: from, inShadow: true }
  const lines = multiLineString(shadows.flat() as never)
  const n = nearestPointOnLine(lines, p, { units: 'meters' })
  return {
    distance: n.properties.dist ?? 0,
    target: n.geometry.coordinates as [number, number],
    inShadow: false,
  }
}
