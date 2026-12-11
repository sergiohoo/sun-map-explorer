<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { STEP_MIN } from '../lib/sun'
import { formatMinutes } from '../lib/tz'
import { useAppStore } from '../stores/app'
import { toMinutes, useSunInfo } from '../composables/useSunInfo'
import type { ShadowStatus } from '../composables/useShadows'

const props = defineProps<{
  status: ShadowStatus
  buildings: number
  ms: number
  cached: boolean
  /** Resolves when shadows for that time are ready (cached), without showing them yet. */
  ensure: (date: string, time: string) => Promise<void>
}>()

const { t } = useI18n()
const store = useAppStore()
const { tz, range, sun, offsetLabel, sunriseLabel, sunsetLabel } = useSunInfo()

const minutes = computed({
  get: () => toMinutes(store.time),
  set: (v: number) => (store.time = formatMinutes(v)),
})

// Keep the chosen time inside the (new) sunrise-sunset window when place or date change.
watch(
  range,
  (r) => {
    const m = toMinutes(store.time)
    if (m < r.min) minutes.value = r.min
    else if (m > r.max) minutes.value = r.max
  },
  { immediate: true },
)

const playing = ref(false)
const MIN_FRAME_MS = 300
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))
let runId = 0

function stop() {
  playing.value = false
  runId++
}

/**
 * Shadow-driven playback: the next time is only shown once its shadows are computed, so the
 * hour in the panel always matches the shadows on the map. Computation of the next frame
 * overlaps with the dwell time of the current one; frames are at least MIN_FRAME_MS apart.
 */
async function play() {
  const id = ++runId
  playing.value = true
  let shownAt = 0
  while (playing.value && id === runId) {
    const m = minutes.value + STEP_MIN
    const next = m > range.value.max ? range.value.min : m
    await props.ensure(store.date, formatMinutes(next))
    const wait = shownAt + MIN_FRAME_MS - performance.now()
    if (wait > 0) await sleep(wait)
    if (!playing.value || id !== runId) return
    minutes.value = next
    shownAt = performance.now()
    await nextTick()
  }
}

function toggle() {
  if (playing.value) stop()
  else void play()
}
onBeforeUnmount(stop)

const fmt = (n: number) => n.toFixed(1)
</script>

<template>
  <section class="field time" aria-labelledby="time-h">
    <h2 id="time-h">{{ t('time.title') }}</h2>
    <label for="date-input">{{ t('time.date') }}</label>
    <input id="date-input" v-model="store.date" type="date" required />
    <label for="time-slider" class="slider-label">
      {{ t('time.hour') }}: <output dir="ltr">{{ store.time }}</output>
    </label>
    <div class="row">
      <button
        type="button"
        class="icon-btn"
        :aria-pressed="playing"
        :aria-label="playing ? t('time.pause') : t('time.play')"
        @click="toggle"
      >
        {{ playing ? '⏸' : '▶' }}
      </button>
      <input
        id="time-slider"
        v-model.number="minutes"
        type="range"
        dir="ltr"
        :min="range.min"
        :max="range.max"
        :step="STEP_MIN"
        :aria-valuetext="store.time"
        @input="stop"
      />
    </div>
    <dl class="sun-info">
      <div>
        <dt>{{ t('sun.azimuth') }}</dt>
        <dd dir="ltr">{{ fmt(sun.azimuth) }}°</dd>
      </div>
      <div>
        <dt>{{ t('sun.altitude') }}</dt>
        <dd dir="ltr">{{ fmt(sun.altitude) }}°</dd>
      </div>
      <div>
        <dt>{{ t('sun.sunrise') }}</dt>
        <dd dir="ltr">{{ sunriseLabel }}</dd>
      </div>
      <div>
        <dt>{{ t('sun.sunset') }}</dt>
        <dd dir="ltr">{{ sunsetLabel }}</dd>
      </div>
    </dl>
    <p class="note">{{ t('sun.zone', { tz, offset: offsetLabel }) }}</p>
    <p v-if="status === 'night'" class="notice" role="status">{{ t('shadows.night') }}</p>
    <p v-else-if="status === 'lowzoom'" class="notice" role="status">{{ t('shadows.lowzoom') }}</p>
    <p v-else-if="status === 'error'" class="notice" role="alert">{{ t('shadows.error') }}</p>
    <p v-else-if="status === 'computing'" class="note" role="status">
      {{ t('shadows.computing') }}
    </p>
    <p v-else-if="status === 'ready'" class="note">
      {{ t('shadows.stats', { n: buildings, ms: cached ? '<1' : ms }) }}
    </p>
  </section>
</template>
