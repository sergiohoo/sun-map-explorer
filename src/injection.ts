import { inject, type InjectionKey } from 'vue'
import type { useAnalysis } from './composables/useAnalysis'
import type { useGeoImport } from './composables/useGeoImport'
import type { useMeasure } from './composables/useMeasure'
import type { useNearest } from './composables/useNearest'

export const AnalysisKey: InjectionKey<ReturnType<typeof useAnalysis>> = Symbol('analysis')
export const NearestKey: InjectionKey<ReturnType<typeof useNearest>> = Symbol('nearest')
export const MeasureKey: InjectionKey<ReturnType<typeof useMeasure>> = Symbol('measure')
export const ImportKey: InjectionKey<ReturnType<typeof useGeoImport>> = Symbol('import')

export function need<T>(key: InjectionKey<T>): T {
  const v = inject(key)
  if (!v) throw new Error(`Missing provider: ${String(key.description)}`)
  return v
}
