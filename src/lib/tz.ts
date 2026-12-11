import tzlookup from 'tz-lookup'

const fmtCache = new Map<string, Intl.DateTimeFormat>()

function fmt(tz: string): Intl.DateTimeFormat {
  let f = fmtCache.get(tz)
  if (!f) {
    f = new Intl.DateTimeFormat('en-US', {
      timeZone: tz,
      hourCycle: 'h23',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    })
    fmtCache.set(tz, f)
  }
  return f
}

/** IANA zone for a coordinate (offline, boundary-accurate). Falls back to UTC if lookup fails. */
export function zoneFor(lat: number, lon: number): string {
  try {
    return tzlookup(lat, lon)
  } catch {
    return 'UTC'
  }
}

/** Offset of `tz` from UTC at the given instant, in minutes (positive = east). DST-aware. */
export function tzOffsetMinutes(instantMs: number, tz: string): number {
  const p: Record<string, number> = {}
  for (const part of fmt(tz).formatToParts(instantMs)) p[part.type] = Number(part.value)
  const asUtc = Date.UTC(p.year!, p.month! - 1, p.day!, p.hour!, p.minute!, p.second!)
  return Math.round((asUtc - Math.floor(instantMs / 1000) * 1000) / 60000)
}

/** Converts a wall-clock date ("YYYY-MM-DD") and time ("HH:MM") in `tz` to a UTC instant (ms). */
export function zonedToInstant(date: string, time: string, tz: string): number {
  const [y, mo, d] = date.split('-').map(Number)
  const [h, mi] = time.split(':').map(Number)
  const guess = Date.UTC(y!, mo! - 1, d!, h!, mi!)
  // Two passes settle the offset around DST transitions.
  let t = guess - tzOffsetMinutes(guess, tz) * 60000
  t = guess - tzOffsetMinutes(t, tz) * 60000
  return t
}

/** Minutes since local midnight of an instant in `tz`. */
export function minutesOfDay(instantMs: number, tz: string): number {
  const local = new Date(instantMs + tzOffsetMinutes(instantMs, tz) * 60000)
  return local.getUTCHours() * 60 + local.getUTCMinutes()
}

export function formatOffset(minutes: number): string {
  const sign = minutes < 0 ? '−' : '+'
  const a = Math.abs(minutes)
  const h = Math.floor(a / 60)
  const m = a % 60
  return `UTC${sign}${h}${m ? ':' + String(m).padStart(2, '0') : ''}`
}

export function formatMinutes(min: number): string {
  const h = Math.floor(min / 60)
  const m = Math.round(min % 60)
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`
}
