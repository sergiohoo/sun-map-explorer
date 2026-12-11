import { computed } from 'vue'
import { dayRange, sunPosition } from '../lib/sun'
import { formatMinutes, formatOffset, tzOffsetMinutes, zoneFor, zonedToInstant } from '../lib/tz'
import { useAppStore } from '../stores/app'

export function toMinutes(hhmm: string): number {
  const [h, m] = hhmm.split(':').map(Number)
  return h! * 60 + m!
}

/** Sun position and day bounds for the chosen place/date/time, in the place's local clock. */
export function useSunInfo() {
  const store = useAppStore()
  const tz = computed(() => zoneFor(store.lat, store.lon))
  const range = computed(() => dayRange(store.date, store.lat, store.lon, tz.value))
  const instant = computed(() => zonedToInstant(store.date, store.time, tz.value))
  const sun = computed(() => sunPosition(store.lat, store.lon, instant.value))
  const offsetLabel = computed(() => formatOffset(tzOffsetMinutes(instant.value, tz.value)))
  const sunriseLabel = computed(() =>
    range.value.sunrise === null ? '—' : formatMinutes(range.value.sunrise),
  )
  const sunsetLabel = computed(() =>
    range.value.sunset === null ? '—' : formatMinutes(range.value.sunset),
  )
  return { tz, range, instant, sun, offsetLabel, sunriseLabel, sunsetLabel }
}
