import polygonClipping, {
  type MultiPolygon,
  type Pair,
  type Polygon,
  type Ring,
} from 'polygon-clipping'
import type { SunPos } from './sun'

/** One building outline (GeoJSON Polygon rings in lng/lat) with its extrusion range in metres. */
export interface BuildingInput {
  rings: number[][][]
  height: number
  minHeight: number
}

export const MAX_LENGTH_FACTOR = 10
const M_PER_DEG = 111_320
const RAD = Math.PI / 180

/** Horizontal distance a point at `h` metres casts its shadow, capped at 10x its height. */
export function shadowLength(h: number, altitudeDeg: number): number {
  if (h <= 0) return 0
  const t = Math.tan(altitudeDeg * RAD)
  return Math.min(t > 0 ? h / t : Infinity, h * MAX_LENGTH_FACTOR)
}

/**
 * Ground shadow of an extruded prism = its footprint swept from the shadow of its base
 * (minHeight) to the shadow of its roof (height), away from the sun. Built as the union of the
 * footprint at both ends plus one parallelogram per edge (so concave/courtyard shapes are right).
 */
function buildingShadow(
  rings: Pair[][],
  height: number,
  minHeight: number,
  dirX: number,
  dirY: number,
  altitude: number,
): MultiPolygon {
  const d1 = shadowLength(minHeight, altitude)
  const d2 = shadowLength(height, altitude)
  // Snapping to 1 cm avoids the near-degenerate edges that crash polygon-clipping's sweep line.
  const snap = (n: number) => Math.round(n * 100) / 100
  const shift = (r: Ring, d: number): Ring =>
    r.map(([x, y]) => [snap(x + dirX * d), snap(y + dirY * d)])
  const pieces: Polygon[] = [rings.map((r) => shift(r, d1)) as Polygon]
  if (d2 - d1 > 1e-6) {
    pieces.push(rings.map((r) => shift(r, d2)) as Polygon)
    for (const ring of rings) {
      for (let i = 0; i < ring.length - 1; i++) {
        const a = ring[i]!
        const b = ring[i + 1]!
        pieces.push([
          [
            shift([a], d1)[0]!,
            shift([b], d1)[0]!,
            shift([b], d2)[0]!,
            shift([a], d2)[0]!,
            shift([a], d1)[0]!,
          ],
        ])
      }
    }
  }
  return safeUnion(pieces)
}

/**
 * polygon-clipping can still throw on pathological input. Rather than lose the whole map, fall
 * back to the un-merged pieces (overlaps only affect opacity, not the footprint).
 */
function safeUnion(geoms: (Polygon | MultiPolygon)[]): MultiPolygon {
  try {
    const [first, ...rest] = geoms
    return polygonClipping.union(first!, ...rest)
  } catch {
    return geoms.flatMap((g) => (isMulti(g) ? g : [g]))
  }
}
const isMulti = (g: Polygon | MultiPolygon): g is MultiPolygon => Array.isArray(g[0]?.[0]?.[0])

function unionChunked(parts: MultiPolygon[], size = 48): MultiPolygon {
  if (parts.length === 0) return []
  let level = parts
  while (level.length > 1) {
    const next: MultiPolygon[] = []
    for (let i = 0; i < level.length; i += size) {
      next.push(safeUnion(level.slice(i, i + size)))
    }
    level = next
  }
  return level[0]!
}

/** Round to ~1 cm so the GeoJSON stays small. */
const r7 = (n: number) => Math.round(n * 1e7) / 1e7

/**
 * Union of all building shadows for one sun position, as lng/lat MultiPolygon coordinates.
 * Works in a local metric frame centred on `origin` (flat-earth, fine for a few km).
 */
export function computeShadows(
  buildings: BuildingInput[],
  sun: SunPos,
  origin: { lat: number; lon: number },
  /** Optional [west, south, east, north] box (lng/lat) the result is clipped to. */
  clip?: [number, number, number, number],
): MultiPolygon {
  if (sun.altitude <= 0) return []
  const kx = M_PER_DEG * Math.cos(origin.lat * RAD)
  const ky = M_PER_DEG
  // Shadows fall opposite to the sun: bearing = azimuth + 180 (clockwise from north).
  const dirX = -Math.sin(sun.azimuth * RAD)
  const dirY = -Math.cos(sun.azimuth * RAD)
  const parts: MultiPolygon[] = []
  for (const b of buildings) {
    if (b.height <= b.minHeight || b.height <= 0) continue
    const rings = b.rings.map((r) =>
      r.map(([lon, lat]) => [(lon! - origin.lon) * kx, (lat! - origin.lat) * ky] as Pair),
    )
    parts.push(buildingShadow(rings, b.height, b.minHeight, dirX, dirY, sun.altitude))
  }
  let merged = unionChunked(parts)
  if (clip && merged.length) {
    const [w, so, e, n] = clip
    const box: Polygon = [
      [
        [(w - origin.lon) * kx, (so - origin.lat) * ky],
        [(e - origin.lon) * kx, (so - origin.lat) * ky],
        [(e - origin.lon) * kx, (n - origin.lat) * ky],
        [(w - origin.lon) * kx, (n - origin.lat) * ky],
        [(w - origin.lon) * kx, (so - origin.lat) * ky],
      ],
    ]
    try {
      merged = polygonClipping.intersection(merged, box)
    } catch {
      // keep the unclipped result
    }
  }
  return merged.map((poly) =>
    poly.map((ring) =>
      ring.map(([x, y]) => [r7(origin.lon + x / kx), r7(origin.lat + y / ky)] as Pair),
    ),
  )
}
