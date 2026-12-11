<script setup lang="ts">
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { need, ImportKey, MeasureKey } from '../injection'
import { formatArea, formatDistance } from '../lib/measure'
import { useToolsStore, type ToolMode } from '../stores/tools'

const { t, locale } = useI18n()
const tools = useToolsStore()
const ms = need(MeasureKey)
const imp = need(ImportKey)
const { layer, visible, error, dragging } = imp
const picker = ref<HTMLInputElement | null>(null)

const modes: { id: ToolMode; key: string }[] = [
  { id: 'analyze', key: 'measure.off' },
  { id: 'distance', key: 'measure.distance' },
  { id: 'area', key: 'measure.area' },
]
const result = computed(() => {
  if (tools.mode === 'distance')
    return ms.pts.value.length >= 2 ? formatDistance(ms.distance.value, locale.value) : ''
  if (tools.mode === 'area')
    return ms.pts.value.length >= 3 ? formatArea(ms.areaM2.value, locale.value) : ''
  return ''
})
function onPick(e: Event) {
  const f = (e.target as HTMLInputElement).files?.[0]
  if (f) void imp.load(f)
  if (picker.value) picker.value.value = ''
}
</script>

<template>
  <section class="field" aria-labelledby="ms-h">
    <h2 id="ms-h">{{ t('measure.title') }}</h2>
    <div class="segmented" role="group" :aria-label="t('measure.title')">
      <button
        v-for="m in modes"
        :key="m.id"
        type="button"
        :class="{ on: tools.mode === m.id }"
        :aria-pressed="tools.mode === m.id"
        @click="tools.mode = m.id"
      >
        {{ t(m.key) }}
      </button>
    </div>
    <template v-if="tools.mode !== 'analyze'">
      <p class="note">
        {{ t(tools.mode === 'distance' ? 'measure.hintDistance' : 'measure.hintArea') }}
      </p>
      <p v-if="result" class="result" role="status">
        {{ t(tools.mode === 'distance' ? 'measure.total' : 'measure.areaIs') }}: {{ result }}
      </p>
      <p v-if="tools.mode === 'area' && ms.perimeter.value" class="note">
        {{ t('measure.perimeter') }}: {{ formatDistance(ms.perimeter.value, locale) }}
      </p>
      <div class="row wrap">
        <button type="button" class="secondary" :disabled="!ms.pts.value.length" @click="ms.undo()">
          {{ t('measure.undo') }}
        </button>
        <button
          type="button"
          class="secondary"
          :disabled="!ms.pts.value.length"
          @click="ms.clear()"
        >
          {{ t('measure.clear') }}
        </button>
      </div>
    </template>
  </section>

  <section class="field" aria-labelledby="im-h">
    <h2 id="im-h">{{ t('import.title') }}</h2>
    <p class="note">{{ t('import.hint') }}</p>
    <input
      ref="picker"
      class="sr-only"
      type="file"
      accept=".geojson,.json,application/geo+json,application/json"
      @change="onPick"
    />
    <button type="button" class="secondary" @click="picker?.click()">
      {{ t('import.choose') }}
    </button>
    <p v-if="dragging" class="notice" role="status">{{ t('import.drop') }}</p>
    <p v-if="error" class="notice" role="alert">{{ t(`import.err.${error}`) }}</p>
    <div v-if="layer" class="card">
      <strong class="fname">{{ layer.name }}</strong>
      <span class="note">{{
        t('import.summary', {
          n: layer.count,
          kinds: layer.kinds.map((k) => t(`import.kind.${k}`)).join(', '),
        })
      }}</span>
      <label class="check">
        <input v-model="visible" type="checkbox" /> {{ t('import.show') }}
      </label>
      <button type="button" class="secondary" @click="imp.remove()">
        {{ t('import.remove') }}
      </button>
    </div>
  </section>
</template>
