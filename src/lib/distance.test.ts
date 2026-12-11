import { describe, expect, it } from 'vitest'
import { haversine } from './distance'

describe('haversine', () => {
  it('matches known distances', () => {
    expect(haversine([0, 0], [0, 0])).toBe(0)
    // Barcelona to Santiago de Chile is ~11,150 km.
    const d = haversine([2.1649, 41.3917], [-70.6064, -33.4172])
    expect(d).toBeGreaterThan(11_050_000)
    expect(d).toBeLessThan(11_250_000)
    // One degree of latitude is ~111.2 km.
    expect(haversine([0, 0], [0, 1])).toBeCloseTo(111_195, -2)
  })
})
