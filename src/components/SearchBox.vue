<script setup lang="ts">
import { ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { GeocodeError, searchPlaces, type GeoResult } from '../lib/geocode'
import { useAppStore } from '../stores/app'

const { t } = useI18n()
const store = useAppStore()
const query = ref('')
const results = ref<GeoResult[]>([])
const status = ref<'idle' | 'loading' | 'done' | 'error'>('idle')
const errorKey = ref<'search.errorNetwork' | 'search.errorServer'>('search.errorNetwork')
const open = ref(false)
let timer: ReturnType<typeof setTimeout> | undefined
let ctrl: AbortController | undefined

watch(query, (q) => {
  clearTimeout(timer)
  ctrl?.abort()
  if (q.trim().length < 3) {
    status.value = 'idle'
    results.value = []
    return
  }
  status.value = 'loading'
  timer = setTimeout(async () => {
    ctrl = new AbortController()
    try {
      results.value = await searchPlaces(q.trim(), store.lang, ctrl.signal)
      status.value = 'done'
      open.value = true
    } catch (e) {
      if ((e as Error).name === 'AbortError') return
      errorKey.value =
        e instanceof GeocodeError && e.kind === 'http'
          ? 'search.errorServer'
          : 'search.errorNetwork'
      status.value = 'error'
    }
  }, 400)
})

function pick(r: GeoResult) {
  store.setPlace(r.lat, r.lon, 16)
  query.value = r.name
  open.value = false
  results.value = []
  status.value = 'idle'
}
</script>

<template>
  <div class="field search">
    <label for="search-input">{{ t('search.label') }}</label>
    <input
      id="search-input"
      v-model="query"
      type="search"
      autocomplete="off"
      role="combobox"
      aria-controls="search-list"
      :aria-expanded="open && results.length > 0"
      :placeholder="t('search.placeholder')"
      @focus="open = true"
      @keydown.esc="open = false"
    />
    <p v-if="status === 'loading'" class="note" role="status">{{ t('search.loading') }}</p>
    <p v-else-if="status === 'error'" class="note error" role="alert">{{ t(errorKey) }}</p>
    <p v-else-if="status === 'done' && results.length === 0" class="note" role="status">
      {{ t('search.none') }}
    </p>
    <ul v-if="open && results.length" id="search-list" class="suggestions" role="listbox">
      <li v-for="r in results" :key="r.id" role="option">
        <button type="button" @click="pick(r)">
          <strong>{{ r.name }}</strong>
          <span>{{ r.detail }}</span>
        </button>
      </li>
    </ul>
  </div>
</template>
