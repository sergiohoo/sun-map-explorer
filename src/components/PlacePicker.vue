<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { PLACES } from '../lib/places'
import { useAppStore } from '../stores/app'

const { t } = useI18n()
const store = useAppStore()
</script>

<template>
  <section class="field">
    <h2>{{ t('places.title') }}</h2>
    <div class="chips">
      <button
        v-for="p in PLACES"
        :key="p.id"
        type="button"
        class="chip"
        @click="store.setPlace(p.lat, p.lon, p.zoom)"
      >
        {{ t(`places.${p.id}`) }}
      </button>
    </div>
  </section>
</template>
