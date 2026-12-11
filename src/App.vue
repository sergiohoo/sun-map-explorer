<script setup lang="ts">
import { computed, provide, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import AboutDialog from './components/AboutDialog.vue'
import AnalysisPanel from './components/AnalysisPanel.vue'
import CoordsInput from './components/CoordsInput.vue'
import PlacePicker from './components/PlacePicker.vue'
import SearchBox from './components/SearchBox.vue'
import TimePanel from './components/TimePanel.vue'
import ToolsPanel from './components/ToolsPanel.vue'
import { useAnalysis } from './composables/useAnalysis'
import { useGeoImport } from './composables/useGeoImport'
import { useMap } from './composables/useMap'
import { useMeasure } from './composables/useMeasure'
import { useNearest } from './composables/useNearest'
import { useShadows } from './composables/useShadows'
import { applyLang } from './i18n'
import { AnalysisKey, ImportKey, MeasureKey, NearestKey } from './injection'
import { LANGS } from './lib/urlState'
import { useAppStore } from './stores/app'
import { useToolsStore } from './stores/tools'

const { t } = useI18n()
const store = useAppStore()
const tools = useToolsStore()
const mapEl = ref<HTMLElement | null>(null)
const collapsed = ref(false)
const about = ref<InstanceType<typeof AboutDialog> | null>(null)
const topDown = computed(() => store.pitch < 5)
type Tab = 'place' | 'sun' | 'analysis' | 'tools'
const tab = ref<Tab>('place')
const tabs: Tab[] = ['place', 'sun', 'analysis', 'tools']

const { map, ready, loaded, centre, setPitch } = useMap(
  mapEl,
  computed(() => t('map.marker')),
)
const { status, stats, ensure, shadowGeometry, getScene } = useShadows(map, ready)
const analysis = useAnalysis(map, ready, getScene)
const nearest = useNearest(map, ready, shadowGeometry, status, getScene)
const measure = useMeasure(map, ready)
const geoImport = useGeoImport(map, ready)
provide(AnalysisKey, analysis)
provide(NearestKey, nearest)
provide(MeasureKey, measure)
provide(ImportKey, geoImport)

watch(() => store.lang, applyLang, { immediate: true })
// Measuring only makes sense while the tools tab is open; leaving it restores "tap to analyse".
watch(tab, (v) => {
  if (v !== 'tools') tools.mode = 'analyze'
})

function useCentre() {
  const c = centre()
  if (c) store.setPlace(c.lat, c.lon, undefined, false)
}
function moveTab(e: KeyboardEvent) {
  const i = tabs.indexOf(tab.value)
  const d = (e.key === 'ArrowRight') !== (store.lang === 'ar') ? 1 : -1
  if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return
  tab.value = tabs[(i + d + tabs.length) % tabs.length]!
}
</script>

<template>
  <div ref="mapEl" class="map" role="application" :aria-label="t('app.title')"></div>
  <div v-if="geoImport.dragging.value" class="drop-overlay" aria-hidden="true">
    {{ t('import.drop') }}
  </div>
  <div v-if="!loaded" class="loading" role="status">
    <span class="spinner" aria-hidden="true"></span>{{ t('loading') }}
  </div>
  <AboutDialog ref="about" />
  <aside class="panel" :class="{ collapsed }">
    <header>
      <h1>{{ t('app.title') }}</h1>
      <div class="head-actions">
        <button
          type="button"
          class="secondary nowrap"
          :aria-label="topDown ? t('view.tilt') : t('view.top')"
          @click="setPitch(topDown ? 58 : 0)"
        >
          <span class="long">{{ topDown ? t('view.tilt') : t('view.top') }}</span>
          <span class="short" aria-hidden="true">{{
            topDown ? t('view.tiltShort') : t('view.topShort')
          }}</span>
        </button>
        <button
          type="button"
          class="icon-btn secondary"
          :aria-label="t('about.open')"
          @click="about?.open($event.currentTarget as HTMLElement)"
        >
          ?
        </button>
        <button
          type="button"
          class="icon-btn"
          :aria-expanded="!collapsed"
          :aria-label="collapsed ? t('panel.expand') : t('panel.collapse')"
          @click="collapsed = !collapsed"
        >
          {{ collapsed ? '▲' : '▼' }}
        </button>
      </div>
    </header>
    <div v-show="!collapsed" class="body">
      <div class="tabs" role="tablist" :aria-label="t('app.title')" @keydown="moveTab">
        <button
          v-for="k in tabs"
          :id="`tab-${k}`"
          :key="k"
          type="button"
          role="tab"
          :aria-selected="tab === k"
          :aria-controls="`panel-${k}`"
          :tabindex="tab === k ? 0 : -1"
          @click="tab = k"
        >
          {{ t(`tabs.${k}`) }}
        </button>
      </div>
      <div :id="`panel-${tab}`" role="tabpanel" :aria-labelledby="`tab-${tab}`">
        <template v-if="tab === 'place'">
          <SearchBox />
          <CoordsInput />
          <PlacePicker />
          <div class="field">
            <button type="button" class="secondary" @click="useCentre">
              {{ t('map.useCenter') }}
            </button>
            <p class="note">{{ t('map.hint') }}</p>
          </div>
          <div class="field">
            <label for="lang">{{ t('lang.label') }}</label>
            <select id="lang" v-model="store.lang">
              <option v-for="l in LANGS" :key="l" :value="l">{{ l.toUpperCase() }}</option>
            </select>
          </div>
        </template>
        <TimePanel
          v-else-if="tab === 'sun'"
          :status="status"
          :buildings="stats.buildings"
          :ms="stats.ms"
          :cached="stats.cached"
          :ensure="ensure"
        />
        <AnalysisPanel v-else-if="tab === 'analysis'" />
        <ToolsPanel v-else />
      </div>
    </div>
  </aside>
</template>
