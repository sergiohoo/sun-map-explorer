<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { formatMinutes } from '../lib/tz'
import type { Slot } from '../lib/sunHours'

const props = defineProps<{ slots: Slot[]; startMin: number; endMin: number }>()
const { t } = useI18n()
const span = computed(() => Math.max(1, props.endMin - props.startMin))
const segs = computed(() =>
  props.slots.map((s) => ({
    ...s,
    width: (s.lengthMin / span.value) * 100,
    label: `${formatMinutes(s.startMin)}–${formatMinutes(s.startMin + s.lengthMin)}`,
  })),
)
</script>

<template>
  <div class="daybar-wrap">
    <ul class="daybar" role="list" dir="ltr" :aria-label="t('analysis.barLabel')">
      <li
        v-for="(s, i) in segs"
        :key="i"
        :class="s.lit ? 'sun' : 'shade'"
        :style="{ width: s.width + '%' }"
        :title="`${s.label}: ${s.lit ? t('analysis.sun') : t('analysis.shade')}`"
      >
        <span class="sr-only"
          >{{ s.label }}: {{ s.lit ? t('analysis.sun') : t('analysis.shade') }}</span
        >
      </li>
    </ul>
    <div class="daybar-axis" dir="ltr" aria-hidden="true">
      <span>{{ formatMinutes(startMin) }}</span>
      <span>{{ formatMinutes((startMin + endMin) / 2) }}</span>
      <span>{{ formatMinutes(endMin) }}</span>
    </div>
    <p class="legend">
      <span class="swatch sun"></span>{{ t('analysis.sun') }} <span class="swatch shade"></span
      >{{ t('analysis.shade') }}
    </p>
  </div>
</template>
