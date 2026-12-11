import * as SunCalc from 'suncalc'
import { minutesOfDay, tzOffsetMinutes, zonedToInstant } from './tz'

export interface SunPos {
  /** Degrees clockwise from north (0 = N, 90 = E, 180 = S, 270 = W). */
  azimuth: number
  /** Degrees above the horizon (negative = below). */
  altitude: number
}

/**
 * NOTE on conventions: SunCalc 1.x returned azimuth in radians measured from the south towards
 * the west. The installed SunCalc 2.x already returns degrees clockwise from north, so no
 * conversion is applied. `sun.test.ts` pins this so a future version swap fails loudly.
 */
export function sunPosition(lat: number, lon: number, instantMs: number): SunPos {
  const p = SunCalc.getPosition(new Date(instantMs), lat, lon)
  return { azimuth: p.azimuth, altitude: p.altitude }
}

export interface DayRange {
  /** Local minutes since midnight, null when the sun does not rise/set that day. */
  sunrise: number | null
  sunset: number | null
  /** Slider bounds (local minutes, multiples of `step`). */
  min: number
  max: number
}

export const STEP_MIN = 10

export function dayRange(date: string, lat: number, lon: number, tz: string): DayRange {
  const noon = zonedToInstant(date, '12:00', tz)
  const t = SunCalc.getTimes(new Date(noon), lat, lon, 0, tzOffsetMinutes(noon, tz))
  const sunrise = t.sunrise ? minutesOfDay(t.sunrise.getTime(), tz) : null
  const sunset = t.sunset ? minutesOfDay(t.sunset.getTime(), tz) : null
  let min = 0
  let max = 24 * 60 - STEP_MIN
  if (sunrise !== null && sunset !== null && sunset > sunrise) {
    min = Math.floor(sunrise / STEP_MIN) * STEP_MIN
    max = Math.min(max, Math.ceil(sunset / STEP_MIN) * STEP_MIN)
  }
  return { sunrise, sunset, min, max }
}
