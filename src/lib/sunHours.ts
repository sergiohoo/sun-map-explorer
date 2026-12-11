import { shadowLength, type BuildingInput } from './shadows'

const M_PER_DEG = 111_320
const RAD = Math.PI / 180

type Pt = [number, number]

/** A building projected into a local metric frame (x east, y north) with its bounding box. */
export interface LocalBuilding {
  rings: Pt[][]
  height: number
  minHeight: number
  minX: number
  minY: number
  maxX: number
  maxY: number
}

export interface SunSample {
  /** Local minutes since midnight where the slot starts. */
  startMin: number
  lengthMin: number
  azimuth: number
  altitude: number
}

export interface Slot {
  startMin: number
  lengthMin: number
  lit: boolean
}

export function projectBuildings(
  buildings: BuildingInput[],
  origin: { lat: number; lon: number },
): LocalBuilding[] {
  const kx = M_PER_DEG * Math.cos(origin.lat * RAD)
  return buildings.map((b) => {
    const rings = b.rings.map((r) =>
      r.map(([lon, lat]) => [(lon! - origin.lon) * kx, (lat! - origin.lat) * M_PER_DEG] as Pt),
    )
    let minX = Infinity,
      minY = Infinity,
      maxX = -Infinity,
      maxY = -Infinity
    for (const [x, y] of rings[0] ?? []) {
      minX = Math.min(minX, x)
      maxX = Math.max(maxX, x)
      minY = Math.min(minY, y)
      maxY = Math.max(maxY, y)
    }
    return { rings, height: b.height, minHeight: b.minHeight, minX, minY, maxX, maxY }
  })
}

/** Even-odd point-in-polygon over all rings (holes/courtyards are outside). */
function insideBuilding(x: number, y: number, b: LocalBuilding): boolean {
  if (x < b.minX || x > b.maxX || y < b.minY || y > b.maxY) return false
  let inside = false
  for (const ring of b.rings) {
    for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
      const [xi, yi] = ring[i]!
      const [xj, yj] = ring[j]!
      if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside
    }
  }
  return inside
}

/**
 * Height of the surface the point stands on: 0 on the ground, or the roof height of the tallest
 * building whose footprint contains it (so a rooftop terrace is not shaded by its own building).
 */
export function surfaceHeight(x: number, y: number, bs: LocalBuilding[]): number {
  let h = 0
  for (const b of bs) if (b.height > h && insideBuilding(x, y, b)) h = b.height
  return h
}

/**
 * Is the point (at height h0) in the shadow of building `b`? Equivalent to the swept-footprint
 * model in shadows.ts, evaluated by marching a ray towards the sun: the building shades the
 * point if the ray passes through the footprint at a distance d where the sun ray is between the
 * building's base and roof, i.e. d lies in [shadowLength(minH - h0), shadowLength(H - h0)].
 */
function shades(
  x: number,
  y: number,
  h0: number,
  b: LocalBuilding,
  ux: number,
  uy: number,
  alt: number,
): boolean {
  const top = b.height - h0
  if (top <= 0) return false
  const dMin = shadowLength(Math.max(0, b.minHeight - h0), alt)
  const dMax = shadowLength(top, alt)
  if (dMax < dMin) return false
  // Reject buildings the ray segment [0, dMax] cannot reach.
  const ex = x + ux * dMax
  const ey = y + uy * dMax
  if (Math.max(x, ex) < b.minX || Math.min(x, ex) > b.maxX) return false
  if (Math.max(y, ey) < b.minY || Math.min(y, ey) > b.maxY) return false

  const ts: number[] = []
  for (const ring of b.rings) {
    for (let i = 0; i < ring.length - 1; i++) {
      const [ax, ay] = ring[i]!
      const [bx, by] = ring[i + 1]!
      const exx = bx - ax
      const eyy = by - ay
      const den = ux * eyy - uy * exx
      if (Math.abs(den) < 1e-12) continue
      const t = ((ax - x) * eyy - (ay - y) * exx) / den
      const s = ((ax - x) * uy - (ay - y) * ux) / den
      if (t >= 0 && s >= 0 && s < 1) ts.push(t)
    }
  }
  ts.sort((p, q) => p - q)
  let state = insideBuilding(x, y, b)
  let prev = 0
  for (const t of ts) {
    if (state && prev <= dMax && t >= dMin) return true
    state = !state
    prev = t
  }
  return state && prev <= dMax
}

export function isShaded(
  x: number,
  y: number,
  h0: number,
  bs: LocalBuilding[],
  sun: { azimuth: number; altitude: number },
): boolean {
  if (sun.altitude <= 0) return true
  const ux = Math.sin(sun.azimuth * RAD)
  const uy = Math.cos(sun.azimuth * RAD)
  for (const b of bs) if (shades(x, y, h0, b, ux, uy, sun.altitude)) return true
  return false
}

export function sunSlots(x: number, y: number, bs: LocalBuilding[], samples: SunSample[]): Slot[] {
  const h0 = surfaceHeight(x, y, bs)
  return samples.map((s) => ({
    startMin: s.startMin,
    lengthMin: s.lengthMin,
    lit: s.altitude > 0 && !isShaded(x, y, h0, bs, s),
  }))
}

export const litMinutes = (slots: Slot[]) =>
  slots.reduce((acc, s) => acc + (s.lit ? s.lengthMin : 0), 0)

/** Merges consecutive slots with the same state for drawing the day bar. */
export function mergeSlots(slots: Slot[]): Slot[] {
  const out: Slot[] = []
  for (const s of slots) {
    const last = out.at(-1)
    if (last && last.lit === s.lit && Math.abs(last.startMin + last.lengthMin - s.startMin) < 1e-6)
      last.lengthMin += s.lengthMin
    else out.push({ ...s })
  }
  return out
}

export interface GridCell {
  lon: number
  lat: number
  hours: number
}

/** Sunlit hours for every cell of a square grid (`size` m wide, `cell` m per cell) around `origin`. */
export function sunGrid(
  buildings: BuildingInput[],
  origin: { lat: number; lon: number },
  size: number,
  cell: number,
  samples: SunSample[],
): GridCell[] {
  const bs = projectBuildings(buildings, origin)
  const n = Math.max(1, Math.round(size / cell))
  const kx = M_PER_DEG * Math.cos(origin.lat * RAD)
  const half = size / 2
  // Per sample, keep only the buildings whose shadow can reach the grid: a point is shaded by
  // building b only if it lies in b's footprint shifted by -u * t (u = direction to the sun), so
  // b's bounding box swept along -u must overlap the grid square.
  const relevant = samples.map((sm) => {
    if (sm.altitude <= 0) return null
    const ux = Math.sin(sm.azimuth * RAD)
    const uy = Math.cos(sm.azimuth * RAD)
    return bs.filter((b) => {
      const d = shadowLength(b.height, sm.altitude)
      const sx = -ux * d
      const sy = -uy * d
      return (
        Math.max(b.maxX, b.maxX + sx) >= -half &&
        Math.min(b.minX, b.minX + sx) <= half &&
        Math.max(b.maxY, b.maxY + sy) >= -half &&
        Math.min(b.minY, b.minY + sy) <= half
      )
    })
  })
  const out: GridCell[] = []
  for (let i = 0; i < n; i++) {
    for (let j = 0; j < n; j++) {
      const x = (i + 0.5 - n / 2) * cell
      const y = (j + 0.5 - n / 2) * cell
      const h0 = surfaceHeight(x, y, bs)
      let lit = 0
      samples.forEach((sm, k) => {
        const rel = relevant[k]
        if (rel && !isShaded(x, y, h0, rel, sm)) lit += sm.lengthMin
      })
      out.push({ lon: origin.lon + x / kx, lat: origin.lat + y / M_PER_DEG, hours: lit / 60 })
    }
  }
  return out
}
