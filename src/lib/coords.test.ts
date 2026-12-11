import { describe, expect, it } from 'vitest'
import { parseCoords } from './coords'

describe('parseCoords', () => {
  it('accepts comma, comma+space and whitespace', () => {
    const want = { lat: 40.758, lon: -73.985 }
    expect(parseCoords('40.758, -73.985')).toEqual(want)
    expect(parseCoords('40.758,-73.985')).toEqual(want)
    expect(parseCoords('  40.758   -73.985 ')).toEqual(want)
    expect(parseCoords('40.758; -73.985')).toEqual(want)
  })
  it('rejects out-of-range and malformed input', () => {
    expect(parseCoords('91, 0')).toBeNull()
    expect(parseCoords('0, 181')).toBeNull()
    expect(parseCoords('abc')).toBeNull()
    expect(parseCoords('40.758')).toBeNull()
    expect(parseCoords('1, 2, 3')).toBeNull()
  })
  it('accepts the limits', () => {
    expect(parseCoords('-90, 180')).toEqual({ lat: -90, lon: 180 })
  })
})
