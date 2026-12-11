import type { BuildingInput } from '../lib/shadows'
import {
  mergeSlots,
  projectBuildings,
  sunGrid,
  sunSlots,
  surfaceHeight,
  type Slot,
  type SunSample,
} from '../lib/sunHours'

export type AnalysisRequest =
  | {
      type: 'point'
      id: number
      point: { lat: number; lon: number }
      buildings: BuildingInput[]
      samples: SunSample[]
    }
  | {
      type: 'grid'
      id: number
      center: { lat: number; lon: number }
      size: number
      cell: number
      buildings: BuildingInput[]
      samples: SunSample[]
    }

export type AnalysisResponse =
  | { type: 'point'; id: number; slots: Slot[]; onRoof: boolean; ms: number }
  | { type: 'grid'; id: number; cells: { lon: number; lat: number; hours: number }[]; ms: number }

self.onmessage = (e: MessageEvent<AnalysisRequest>) => {
  const m = e.data
  const t0 = performance.now()
  if (m.type === 'point') {
    const bs = projectBuildings(m.buildings, m.point)
    const onRoof = surfaceHeight(0, 0, bs) > 0
    const slots = mergeSlots(sunSlots(0, 0, bs, m.samples))
    self.postMessage({
      type: 'point',
      id: m.id,
      slots,
      onRoof,
      ms: Math.round(performance.now() - t0),
    } satisfies AnalysisResponse)
  } else {
    const cells = sunGrid(m.buildings, m.center, m.size, m.cell, m.samples)
    self.postMessage({
      type: 'grid',
      id: m.id,
      cells,
      ms: Math.round(performance.now() - t0),
    } satisfies AnalysisResponse)
  }
}
