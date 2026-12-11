import { describe, expect, it } from 'vitest'
import { computeShadows, type BuildingInput } from './shadows'
import {
  litMinutes,
  mergeSlots,
  projectBuildings,
  sunGrid,
  sunSlots,
  surfaceHeight,
  isShaded,
  type SunSample,
} from './sunHours'
import { nearestShadow } from './nearest'
import { formatArea, formatDistance, pathLengthMeters, polygonAreaM2 } from './measure'
import { GeoJsonError, parseGeoJson } from './geojson'
import booleanPointInPolygon from '@turf/boolean-point-in-polygon'
import { multiPolygon, point } from '@turf/helpers'

const origin = { lat: 0, lon: 0 }
const M = 1 / 111_320
const box = (x: number, y: number, w: number, d: number, h: number, minH = 0): BuildingInput => ({
  rings: [
    [
      [x * M, y * M],
      [(x + w) * M, y * M],
      [(x + w) * M, (y + d) * M],
      [x * M, (y + d) * M],
      [x * M, y * M],
    ],
  ],
  height: h,
  minHeight: minH,
})

describe('isShaded (ray) matches the swept-shadow polygons', () => {
  const buildings = [
    box(0, 0, 10, 10, 20),
    box(25, 5, 8, 14, 35),
    box(-20, 30, 12, 6, 12, 4),
    box(5, -30, 20, 8, 50),
  ]
  const lb = projectBuildings(buildings, origin)
  for (const sun of [
    { azimuth: 90, altitude: 40 },
    { azimuth: 200, altitude: 25 },
    { azimuth: 300, altitude: 60 },
  ]) {
    it(`az ${sun.azimuth} alt ${sun.altitude}`, () => {
      const mp = multiPolygon(computeShadows(buildings, sun, origin) as never)
      let mismatches = 0
      let total = 0
      for (let x = -80; x <= 80; x += 3.7) {
        for (let y = -80; y <= 80; y += 3.7) {
          if (surfaceHeight(x, y, lb) > 0) continue // roof points use a different model
          total++
          const poly = booleanPointInPolygon(point([x * M, y * M]), mp)
          if (poly !== isShaded(x, y, 0, lb, sun)) mismatches++
        }
      }
      expect(mismatches / total).toBeLessThan(0.005)
    })
  }
})

describe('sun hours', () => {
  const samples = (alt: number, az: number): SunSample[] => [
    { startMin: 600, lengthMin: 15, azimuth: az, altitude: alt },
    { startMin: 615, lengthMin: 15, azimuth: az, altitude: alt },
  ]
  it('is shaded behind a tall building and lit far away', () => {
    // Sun in the east at 45°; building east of the origin, 10 m tall.
    const lb = projectBuildings([box(5, -5, 10, 10, 10)], origin)
    expect(litMinutes(sunSlots(0, 0, lb, samples(45, 90)))).toBe(0)
    expect(litMinutes(sunSlots(-30, 0, lb, samples(45, 90)))).toBe(30)
  })
  it('treats the sun below the horizon as shade', () => {
    expect(litMinutes(sunSlots(0, 0, [], samples(-2, 90)))).toBe(0)
  })
  it('does not shade a rooftop with its own building', () => {
    const lb = projectBuildings([box(0, 0, 10, 10, 30), box(20, 0, 10, 10, 20)], origin)
    expect(surfaceHeight(5, 5, lb)).toBe(30)
    // On the 30 m roof the 20 m neighbour (east, sun in the east) cannot shade it.
    expect(litMinutes(sunSlots(5, 5, lb, samples(30, 90)))).toBe(30)
  })
  it('merges consecutive slots for the day bar', () => {
    const merged = mergeSlots([
      { startMin: 0, lengthMin: 15, lit: true },
      { startMin: 15, lengthMin: 15, lit: true },
      { startMin: 30, lengthMin: 15, lit: false },
    ])
    expect(merged).toEqual([
      { startMin: 0, lengthMin: 30, lit: true },
      { startMin: 30, lengthMin: 15, lit: false },
    ])
  })
  it('builds a grid with shade behind the building', () => {
    const cells = sunGrid([box(-5, -8, 10, 16, 20)], origin, 100, 10, samples(45, 90))
    expect(cells).toHaveLength(100)
    const west = cells.find((c) => Math.abs(c.lon / M + 15) < 1 && Math.abs(c.lat / M - 5) < 1)!
    const east = cells.find((c) => Math.abs(c.lon / M - 25) < 1 && Math.abs(c.lat / M - 5) < 1)!
    expect(west.hours).toBe(0) // 10 m west of the wall, inside the 20 m shadow
    expect(east.hours).toBe(0.5)
  })
})

describe('sunGrid prefilter', () => {
  it('gives the same hours as the per-point calculation', () => {
    const bs = [box(0, 0, 10, 10, 20), box(25, 5, 8, 14, 35), box(-20, 30, 12, 6, 12)]
    const sm: SunSample[] = [20, 40, 70].flatMap((alt, i) =>
      [100, 190, 280].map((az, j) => ({
        startMin: (i * 3 + j) * 15,
        lengthMin: 15,
        azimuth: az,
        altitude: alt,
      })),
    )
    const cells = sunGrid(bs, origin, 120, 10, sm)
    const lb = projectBuildings(bs, origin)
    for (const c of cells) {
      const x = c.lon / M
      const y = c.lat / M
      expect(c.hours).toBeCloseTo(litMinutes(sunSlots(x, y, lb, sm)) / 60, 6)
    }
  })
})

describe('nearestShadow', () => {
  const sq = [
    [
      [
        [0, 0],
        [0.001, 0],
        [0.001, 0.001],
        [0, 0.001],
        [0, 0],
      ],
    ],
  ]
  it('is 0 when already in shadow', () => {
    expect(nearestShadow(sq, [0.0005, 0.0005])).toMatchObject({ distance: 0, inShadow: true })
  })
  it('measures to the closest edge', () => {
    const r = nearestShadow(sq, [0.002, 0.0005])!
    expect(r.inShadow).toBe(false)
    expect(r.distance).toBeGreaterThan(105)
    expect(r.distance).toBeLessThan(118) // ~111 m for 0.001° of longitude at the equator
    expect(r.target[0]).toBeCloseTo(0.001, 5)
  })
  it('returns null with no shadows', () => {
    expect(nearestShadow([], [0, 0])).toBeNull()
  })
})

describe('measure', () => {
  it('computes length and area', () => {
    expect(
      pathLengthMeters([
        [0, 0],
        [0.001, 0],
      ]),
    ).toBeGreaterThan(110)
    expect(pathLengthMeters([[0, 0]])).toBe(0)
    // ~100 m x ~100 m square near the equator = ~1 ha
    const a = polygonAreaM2([
      [0, 0],
      [0.0009, 0],
      [0.0009, 0.0009],
      [0, 0.0009],
    ])
    expect(a).toBeGreaterThan(9_700)
    expect(a).toBeLessThan(10_100)
    expect(
      polygonAreaM2([
        [0, 0],
        [1, 1],
      ]),
    ).toBe(0)
  })
  it('formats units', () => {
    expect(formatDistance(850, 'en')).toBe('850 m')
    expect(formatDistance(1234, 'en')).toBe('1.23 km')
    expect(formatArea(12_000, 'en')).toBe('12,000 m² (1.2 ha)')
  })
})

describe('parseGeoJson', () => {
  it('accepts collections, features and bare geometries', () => {
    const p = parseGeoJson(
      JSON.stringify({
        type: 'FeatureCollection',
        features: [
          { type: 'Feature', properties: {}, geometry: { type: 'Point', coordinates: [1, 2] } },
          {
            type: 'Feature',
            properties: {},
            geometry: {
              type: 'LineString',
              coordinates: [
                [0, 0],
                [3, 4],
              ],
            },
          },
        ],
      }),
    )
    expect(p.count).toBe(2)
    expect(p.kinds.sort()).toEqual(['line', 'point'])
    expect(p.bounds).toEqual([0, 0, 3, 4])
    expect(
      parseGeoJson('{"type":"Polygon","coordinates":[[[0,0],[1,0],[1,1],[0,0]]]}').kinds,
    ).toEqual(['polygon'])
  })
  it('rejects bad input with a code', () => {
    const code = (s: string) => {
      try {
        parseGeoJson(s)
      } catch (e) {
        return (e as GeoJsonError).code
      }
    }
    expect(code('nope')).toBe('invalid-json')
    expect(code('{"hello":1}')).toBe('not-geojson')
    expect(code('{"type":"FeatureCollection","features":[]}')).toBe('empty')
  })
})
