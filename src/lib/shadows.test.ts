import { describe, expect, it } from 'vitest'
import { computeShadows, shadowLength, type BuildingInput } from './shadows'

const origin = { lat: 0, lon: 0 }
const M = 1 / 111_320 // degrees per metre at the equator
/** 10 x 10 m square with its south-west corner at the origin. */
const square = (h: number, minH = 0): BuildingInput => ({
  rings: [
    [
      [0, 0],
      [10 * M, 0],
      [10 * M, 10 * M],
      [0, 10 * M],
      [0, 0],
    ],
  ],
  height: h,
  minHeight: minH,
})
const bbox = (mp: number[][][][]) => {
  const pts = mp.flat(2)
  const xs = pts.map((p) => p[0]! / M)
  const ys = pts.map((p) => p[1]! / M)
  return {
    minX: Math.min(...xs),
    maxX: Math.max(...xs),
    minY: Math.min(...ys),
    maxY: Math.max(...ys),
  }
}

describe('shadowLength', () => {
  it('is height / tan(altitude), capped at 10x height', () => {
    expect(shadowLength(10, 45)).toBeCloseTo(10)
    expect(shadowLength(10, 30)).toBeCloseTo(17.32, 1)
    expect(shadowLength(10, 1)).toBe(100)
    expect(shadowLength(10, 0)).toBe(100)
  })
})

describe('computeShadows', () => {
  it('casts north when the sun is due south (azimuth 180)', () => {
    const b = bbox(computeShadows([square(10)], { azimuth: 180, altitude: 45 }, origin))
    expect(b.minX).toBeCloseTo(0, 1)
    expect(b.maxX).toBeCloseTo(10, 1)
    expect(b.minY).toBeCloseTo(0, 1)
    expect(b.maxY).toBeCloseTo(20, 1) // 10 m footprint + 10 m shadow
  })
  it('casts west when the sun is in the east, and east when it is in the west', () => {
    const w = bbox(computeShadows([square(10)], { azimuth: 90, altitude: 45 }, origin))
    expect(w.minX).toBeCloseTo(-10, 1)
    expect(w.maxX).toBeCloseTo(10, 1)
    const e = bbox(computeShadows([square(10)], { azimuth: 270, altitude: 45 }, origin))
    expect(e.maxX).toBeCloseTo(20, 1)
  })
  it('sweeps the outline: an L-shaped diagonal shadow is one connected polygon', () => {
    const mp = computeShadows([square(10)], { azimuth: 225, altitude: 45 }, origin)
    expect(mp).toHaveLength(1)
    const b = bbox(mp)
    expect(b.maxX).toBeCloseTo(10 + 7.07, 1)
    expect(b.maxY).toBeCloseTo(10 + 7.07, 1)
  })
  it('floating parts shade only beyond the base shadow', () => {
    // minHeight 10, height 20, alt 45: swept from 10 m to 20 m north of the footprint.
    const b = bbox(computeShadows([square(20, 10)], { azimuth: 180, altitude: 45 }, origin))
    expect(b.minY).toBeCloseTo(10, 1)
    expect(b.maxY).toBeCloseTo(30, 1)
  })
  it('caps very long shadows when the sun is low', () => {
    const b = bbox(computeShadows([square(10)], { azimuth: 180, altitude: 0.5 }, origin))
    expect(b.maxY).toBeCloseTo(10 + 100, 0)
  })
  it('clips the result to the given box', () => {
    const clip: [number, number, number, number] = [-5 * M, -5 * M, 15 * M, 12 * M]
    const b = bbox(computeShadows([square(10)], { azimuth: 180, altitude: 45 }, origin, clip))
    expect(b.maxY).toBeCloseTo(12, 1)
    expect(b.minX).toBeCloseTo(0, 1)
  })
  it('returns nothing at night and merges overlapping shadows', () => {
    expect(computeShadows([square(10)], { azimuth: 180, altitude: -5 }, origin)).toEqual([])
    const two = computeShadows([square(10), square(10)], { azimuth: 180, altitude: 45 }, origin)
    expect(two).toHaveLength(1)
  })
})
