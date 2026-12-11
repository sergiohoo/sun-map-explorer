import { dayRange, sunPosition, type DayRange } from './sun'
import type { SunSample } from './sunHours'
import { zonedToInstant } from './tz'

export const SAMPLE_STEP_MIN = 15

const hhmm = (min: number) =>
  `${String(Math.floor(min / 60)).padStart(2, '0')}:${String(Math.floor(min % 60)).padStart(2, '0')}`

/**
 * One sample per `step` minutes between sunrise and sunset (local clock of the place), taken at the
 * middle of each slot. Polar day/night falls back to the whole day (the altitude test decides).
 */
export function buildSamples(
  date: string,
  lat: number,
  lon: number,
  tz: string,
  step = SAMPLE_STEP_MIN,
  range: DayRange = dayRange(date, lat, lon, tz),
): { samples: SunSample[]; startMin: number; endMin: number } {
  const startMin = range.sunrise ?? 0
  const endMin = range.sunset ?? 24 * 60
  const samples: SunSample[] = []
  for (let t = startMin; t < endMin - 1e-6; t += step) {
    const len = Math.min(step, endMin - t)
    const mid = t + len / 2
    const instant = zonedToInstant(date, hhmm(mid), tz) + (mid % 1) * 60000
    const p = sunPosition(lat, lon, instant)
    samples.push({ startMin: t, lengthMin: len, azimuth: p.azimuth, altitude: p.altitude })
  }
  return { samples, startMin, endMin }
}
