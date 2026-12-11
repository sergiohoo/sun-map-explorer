<script setup lang="ts">
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { MAX_GRID_M } from '../composables/useAnalysis'
import { need, AnalysisKey, NearestKey } from '../injection'
import { formatDistance } from '../lib/measure'
import { litMinutes } from '../lib/sunHours'
import { useAppStore } from '../stores/app'
import { useToolsStore } from '../stores/tools'
import DayBar from './DayBar.vue'

const { t, locale } = useI18n()
const store = useAppStore()
const tools = useToolsStore()
const a = need(AnalysisKey)
const n = need(NearestKey)
const { pointStatus, slots, onRoof, window: win, gridStatus, gridInfo } = a
const { result, gps } = n

const size = ref(200)
const totalMin = computed(() => litMinutes(slots.value))
const dateLabel = computed(() =>
  new Intl.DateTimeFormat(locale.value, { day: 'numeric', month: 'long', timeZone: 'UTC' }).format(
    new Date(`${store.date}T00:00:00Z`),
  ),
)
const hoursText = computed(() => {
  const h = Math.floor(totalMin.value / 60)
  const m = Math.round(totalMin.value % 60)
  return totalMin.value <= 0
    ? t('analysis.noSun', { date: dateLabel.value })
    : t('analysis.hours', { h, m, date: dateLabel.value })
})
const distText = computed(() =>
  result.value.kind === 'found' ? formatDistance(result.value.r.distance, locale.value) : '',
)
const bigArea = computed(() => size.value > MAX_GRID_M)
</script>

<template>
  <section class="field" aria-labelledby="an-h">
    <h2 id="an-h">{{ t('analysis.title') }}</h2>
    <p v-if="!tools.point" class="note">{{ t('analysis.tapHint') }}</p>
    <template v-else>
      <p class="note" dir="ltr">
        {{ tools.point.lat.toFixed(5) }}, {{ tools.point.lon.toFixed(5) }}
      </p>
      <p v-if="pointStatus === 'computing'" class="note" role="status">
        {{ t('analysis.computing') }}
      </p>
      <p v-else-if="pointStatus === 'outside'" class="notice" role="status">
        {{ t('analysis.outside') }}
      </p>
      <p v-else-if="pointStatus === 'noscene'" class="notice" role="status">
        {{ t('analysis.noscene') }}
      </p>
      <p v-else-if="pointStatus === 'error'" class="notice" role="alert">
        {{ t('shadows.error') }}
      </p>
      <template v-else-if="pointStatus === 'ready'">
        <p class="result" role="status">{{ hoursText }}</p>
        <DayBar :slots="slots" :start-min="win.startMin" :end-min="win.endMin" />
        <p v-if="onRoof" class="note">{{ t('analysis.onRoof') }}</p>
      </template>
    </template>
  </section>

  <section class="field" aria-labelledby="ns-h">
    <h2 id="ns-h">{{ t('nearest.title') }}</h2>
    <div class="row wrap">
      <button type="button" class="secondary" :disabled="!tools.point" @click="n.fromPoint()">
        {{ t('nearest.fromPoint') }}
      </button>
      <button type="button" class="secondary" :disabled="gps === 'asking'" @click="n.locate()">
        {{ gps === 'asking' ? t('nearest.locating') : t('nearest.fromGps') }}
      </button>
    </div>
    <p v-if="gps === 'denied'" class="notice" role="alert">{{ t('nearest.denied') }}</p>
    <p v-else-if="gps === 'unavailable' || gps === 'error'" class="notice" role="alert">
      {{ t('nearest.gpsError') }}
    </p>
    <p v-if="result.kind === 'found' && result.r.inShadow" class="result" role="status">
      {{ t('nearest.inShadow', { time: store.time }) }}
    </p>
    <p v-else-if="result.kind === 'found'" class="result" role="status">
      {{ t('nearest.found', { d: distText, time: store.time }) }}
    </p>
    <p v-else-if="result.kind === 'night'" class="notice" role="status">{{ t('shadows.night') }}</p>
    <p v-else-if="result.kind === 'none'" class="notice" role="status">{{ t('nearest.none') }}</p>
    <p v-else-if="result.kind === 'outside'" class="notice" role="status">
      {{ t('nearest.outside') }}
    </p>
    <p v-else-if="result.kind === 'wait'" class="note" role="status">
      {{ t('shadows.computing') }}
    </p>
  </section>

  <section class="field" aria-labelledby="hm-h">
    <h2 id="hm-h">{{ t('heat.title') }}</h2>
    <label for="heat-size">{{ t('heat.size') }}</label>
    <div class="row">
      <input
        id="heat-size"
        v-model.number="size"
        type="number"
        inputmode="numeric"
        min="50"
        step="10"
        :aria-invalid="bigArea"
      />
      <button type="button" :disabled="gridStatus === 'computing'" @click="a.runGrid(size)">
        {{ t('heat.run') }}
      </button>
    </div>
    <p v-if="bigArea || gridStatus === 'toobig'" class="notice" role="alert">
      {{ t('heat.tooBig', { max: MAX_GRID_M }) }}
    </p>
    <p class="note">{{ t('heat.centerHint') }}</p>
    <p v-if="gridStatus === 'computing'" class="note" role="status">
      {{ t('analysis.computing') }}
    </p>
    <p v-else-if="gridStatus === 'outside'" class="notice" role="status">
      {{ t('analysis.outside') }}
    </p>
    <p v-else-if="gridStatus === 'noscene'" class="notice" role="status">
      {{ t('analysis.noscene') }}
    </p>
    <p v-else-if="gridStatus === 'error'" class="notice" role="alert">{{ t('shadows.error') }}</p>
    <template v-else-if="gridStatus === 'ready'">
      <p class="note" role="status">{{ t('heat.done', { n: gridInfo.cells, ms: gridInfo.ms }) }}</p>
      <div class="ramp" dir="ltr" aria-hidden="true"></div>
      <div class="ramp-axis" dir="ltr">
        <span>0 h</span><span>{{ t('heat.max', { h: Math.ceil(gridInfo.maxHours) }) }}</span>
      </div>
      <button type="button" class="secondary" @click="a.clearGrid()">{{ t('heat.clear') }}</button>
    </template>
  </section>
</template>
