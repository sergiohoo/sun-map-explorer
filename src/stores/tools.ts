import { defineStore } from 'pinia'
import { ref } from 'vue'

export type ToolMode = 'analyze' | 'distance' | 'area'
export interface Pt {
  lat: number
  lon: number
}

/** Shared state of the analysis/measurement tools (map clicks are routed by `mode`). */
export const useToolsStore = defineStore('tools', () => {
  const mode = ref<ToolMode>('analyze')
  /** Point tapped for sun-hours / nearest-shadow analysis. */
  const point = ref<Pt | null>(null)
  /** Phone location (Geolocation API), only after the user grants permission. */
  const userPoint = ref<Pt | null>(null)
  /** Start of the nearest-shadow search. */
  const nearestFrom = ref<'point' | 'gps' | null>(null)
  return { mode, point, userPoint, nearestFrom }
})
