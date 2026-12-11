import { defineStore } from 'pinia'
import { computed, ref, watch } from 'vue'
import type { Lang, ShareState } from '../lib/urlState'
import { parseShareState, serializeShareState } from '../lib/urlState'
import { PLACES } from '../lib/places'

export const DEFAULT_PITCH = 58

function todayISO(): string {
  const d = new Date()
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}

function detectLang(): Lang {
  const l = navigator.language.slice(0, 2)
  return l === 'es' || l === 'ar' ? l : 'en'
}

export const useAppStore = defineStore('app', () => {
  const def = PLACES[0]!
  const initial = parseShareState(location.search)
  const lat = ref(initial.lat ?? def.lat)
  const lon = ref(initial.lon ?? def.lon)
  const zoom = ref(initial.zoom ?? def.zoom)
  const pitch = ref(initial.pitch ?? DEFAULT_PITCH)
  const date = ref(initial.date ?? todayISO())
  const time = ref(initial.time ?? '12:00')
  const lang = ref<Lang>(initial.lang ?? detectLang())
  /** Bumped when the place is chosen by the user, so the map knows to fly there. */
  const flyRequest = ref(0)

  const shareState = computed<ShareState>(() => ({
    lat: lat.value,
    lon: lon.value,
    zoom: zoom.value,
    pitch: pitch.value,
    date: date.value,
    time: time.value,
    lang: lang.value,
  }))

  /** Chooses a place; `fly` asks the map to animate there (not needed for long-press). */
  function setPlace(la: number, lo: number, z?: number, fly = true) {
    lat.value = la
    lon.value = lo
    if (z !== undefined) zoom.value = z
    if (fly) flyRequest.value++
  }

  let timer: ReturnType<typeof setTimeout> | undefined
  watch(
    shareState,
    (s) => {
      clearTimeout(timer)
      timer = setTimeout(() => {
        history.replaceState(null, '', `${location.pathname}?${serializeShareState(s)}`)
      }, 250)
    },
    { deep: true, immediate: true },
  )

  return { lat, lon, zoom, pitch, date, time, lang, flyRequest, shareState, setPlace }
})
