import { describe, expect, it } from 'vitest'
import { dayRange, sunPosition } from './sun'
import { formatOffset, minutesOfDay, tzOffsetMinutes, zonedToInstant, zoneFor } from './tz'

describe('tz', () => {
  it('finds zones offline', () => {
    expect(zoneFor(40.758, -73.985)).toBe('America/New_York')
    expect(zoneFor(-33.45, -70.65)).toBe('America/Santiago')
    expect(zoneFor(25.19, 55.27)).toBe('Asia/Dubai')
  })
  it('converts wall time to UTC with DST', () => {
    expect(new Date(zonedToInstant('2026-06-21', '12:00', 'America/New_York')).toISOString()).toBe(
      '2026-06-21T16:00:00.000Z',
    )
    expect(new Date(zonedToInstant('2026-01-21', '12:00', 'America/New_York')).toISOString()).toBe(
      '2026-01-21T17:00:00.000Z',
    )
  })
  it('round-trips minutes of day and formats offsets', () => {
    const t = zonedToInstant('2026-06-21', '09:30', 'Asia/Kolkata')
    expect(minutesOfDay(t, 'Asia/Kolkata')).toBe(9 * 60 + 30)
    expect(formatOffset(tzOffsetMinutes(t, 'Asia/Kolkata'))).toBe('UTC+5:30')
    expect(formatOffset(-240)).toBe('UTC−4')
  })
})

describe('sun', () => {
  it('uses north-based degrees (pins the SunCalc convention)', () => {
    // Midtown, solar noon on the June solstice is ~12:57 EDT: sun due south, ~72.7° high.
    const t = zonedToInstant('2026-06-21', '12:57', 'America/New_York')
    const p = sunPosition(40.758, -73.985, t)
    expect(p.azimuth).toBeGreaterThan(176)
    expect(p.azimuth).toBeLessThan(184)
    expect(p.altitude).toBeGreaterThan(71.5)
    expect(p.altitude).toBeLessThan(73.5)
    // Morning sun is in the east, evening sun in the west.
    expect(
      sunPosition(40.758, -73.985, zonedToInstant('2026-06-21', '08:00', 'America/New_York'))
        .azimuth,
    ).toBeLessThan(120)
    expect(
      sunPosition(40.758, -73.985, zonedToInstant('2026-06-21', '18:00', 'America/New_York'))
        .azimuth,
    ).toBeGreaterThan(240)
  })
  it('gives local sunrise/sunset bounds', () => {
    const r = dayRange('2026-06-21', 40.758, -73.985, 'America/New_York')
    expect(r.sunrise).toBeGreaterThan(5 * 60)
    expect(r.sunrise).toBeLessThan(5.7 * 60)
    expect(r.sunset).toBeGreaterThan(20 * 60)
    expect(r.sunset).toBeLessThan(20.6 * 60)
    expect(r.min % 10).toBe(0)
  })
  it('falls back to the full day in polar night', () => {
    const r = dayRange('2026-12-21', 78.2, 15.6, 'Arctic/Longyearbyen')
    expect(r.sunrise).toBeNull()
    expect(r.min).toBe(0)
  })
})
