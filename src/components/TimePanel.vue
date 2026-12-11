<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { STEP_MIN } from '../lib/sun'
import { formatMinutes } from '../lib/tz'
import { useAppStore } from '../stores/app'
import { toMinutes, useSunInfo } from '../composables/useSunInfo'
import type { ShadowStatus } from '../composables/useShadows'

defineProps<{ status: ShadowStatus; buildings: number; ms: number; cached: boolean }>()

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
let timer: ReturnType<typeof setInterval> | undefined
function stop() {
  playing.value = false
  clearInterval(timer)
}
function toggle() {
  if (playing.value) return stop()
  playing.value = true
  timer = setInterval(() => {
    const next = minutes.value + STEP_MIN
    minutes.value = next > range.value.max ? range.value.min : next
  }, 400)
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
