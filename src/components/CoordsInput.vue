<script setup lang="ts">
import { ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { parseCoords } from '../lib/coords'
import { useAppStore } from '../stores/app'

const { t } = useI18n()
const store = useAppStore()
const text = ref('')
const invalid = ref(false)

function go() {
  const c = parseCoords(text.value)
  invalid.value = !c
  if (c) store.setPlace(c.lat, c.lon, 17)
}
</script>

<template>
  <form class="field coords" @submit.prevent="go">
    <label for="coords-input">{{ t('coords.label') }}</label>
    <div class="row">
      <input
        id="coords-input"
        v-model="text"
        inputmode="decimal"
        autocomplete="off"
        dir="ltr"
        :placeholder="t('coords.placeholder')"
        :aria-invalid="invalid"
        aria-describedby="coords-err"
        @input="invalid = false"
      />
      <button type="submit">{{ t('coords.go') }}</button>
    </div>
    <p v-if="invalid" id="coords-err" class="note error" role="alert">{{ t('coords.invalid') }}</p>
  </form>
</template>
