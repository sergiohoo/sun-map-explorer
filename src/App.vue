<script setup lang="ts">
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import CoordsInput from './components/CoordsInput.vue'
import PlacePicker from './components/PlacePicker.vue'
import SearchBox from './components/SearchBox.vue'
import TimePanel from './components/TimePanel.vue'
import { useShadows } from './composables/useShadows'
import { useMap } from './composables/useMap'
import { LANGS } from './lib/urlState'
import { applyLang } from './i18n'
import { useAppStore } from './stores/app'
import { watch } from 'vue'

const { t } = useI18n()
const store = useAppStore()
const mapEl = ref<HTMLElement | null>(null)
const collapsed = ref(false)
const { map, ready, centre } = useMap(
  mapEl,
  computed(() => t('map.marker')),
)

const { status, stats, ensure } = useShadows(map, ready)

watch(() => store.lang, applyLang, { immediate: true })

function useCentre() {
  const c = centre()
  if (c) store.setPlace(c.lat, c.lon, undefined, false)
}
</script>

<template>
  <div ref="mapEl" class="map" role="application" :aria-label="t('app.title')"></div>
  <aside class="panel" :class="{ collapsed }">
    <header>
      <h1>{{ t('app.title') }}</h1>
      <button
        type="button"
        class="icon-btn"
        :aria-expanded="!collapsed"
        :aria-label="collapsed ? t('panel.expand') : t('panel.collapse')"
        @click="collapsed = !collapsed"
      >
        {{ collapsed ? '▲' : '▼' }}
      </button>
    </header>
    <div v-show="!collapsed" class="body">
      <TimePanel
        :status="status"
        :buildings="stats.buildings"
        :ms="stats.ms"
        :cached="stats.cached"
        :ensure="ensure"
      />
      <SearchBox />
      <CoordsInput />
      <PlacePicker />
      <div class="field">
        <button type="button" class="secondary" @click="useCentre">{{ t('map.useCenter') }}</button>
        <p class="note">{{ t('map.hint') }}</p>
      </div>
      <div class="field">
        <label for="lang">{{ t('lang.label') }}</label>
        <select id="lang" v-model="store.lang">
          <option v-for="l in LANGS" :key="l" :value="l">{{ l.toUpperCase() }}</option>
        </select>
      </div>
    </div>
  </aside>
</template>
