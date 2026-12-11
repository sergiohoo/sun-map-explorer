<script setup lang="ts">
import { ref } from 'vue'
import { useI18n } from 'vue-i18n'

const { t } = useI18n()
const dlg = ref<HTMLDialogElement | null>(null)
let opener: HTMLElement | null = null
/** Opens the modal and remembers who opened it, so focus returns there when it closes. */
defineExpose({
  open: (from?: HTMLElement | null) => {
    opener = from ?? (document.activeElement as HTMLElement | null)
    dlg.value?.showModal()
  },
})
function onClose() {
  opener?.focus()
  opener = null
}
const points = ['sun', 'shadow', 'hours', 'data'] as const
const limits = ['heights', 'trees', 'flat', 'area'] as const
</script>

<template>
  <dialog
    ref="dlg"
    class="about"
    aria-labelledby="about-h"
    @click.self="dlg?.close()"
    @close="onClose"
  >
    <article>
      <header>
        <h2 id="about-h">{{ t('about.title') }}</h2>
        <button type="button" class="icon-btn" :aria-label="t('about.close')" @click="dlg?.close()">
          ✕
        </button>
      </header>
      <p>{{ t('about.intro') }}</p>
      <h3>{{ t('about.howTitle') }}</h3>
      <ol>
        <li v-for="k in points" :key="k">{{ t(`about.how.${k}`) }}</li>
      </ol>
      <h3>{{ t('about.limitsTitle') }}</h3>
      <ul>
        <li v-for="k in limits" :key="k">{{ t(`about.limits.${k}`) }}</li>
      </ul>
      <h3>{{ t('about.creditsTitle') }}</h3>
      <ul>
        <li>
          <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener"
            >© OpenStreetMap</a
          >
          {{ t('about.credits.osm') }}
        </li>
        <li>
          <a href="https://openfreemap.org" target="_blank" rel="noopener">OpenFreeMap</a>
          {{ t('about.credits.ofm') }}
        </li>
        <li>
          <a href="https://photon.komoot.io" target="_blank" rel="noopener">Photon (Komoot)</a>
          {{ t('about.credits.photon') }}
        </li>
        <li>{{ t('about.credits.libs') }}</li>
      </ul>
      <p class="note">{{ t('about.mapbox') }}</p>
    </article>
  </dialog>
</template>
