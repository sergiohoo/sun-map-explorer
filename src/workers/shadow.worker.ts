import { computeShadows, type BuildingInput } from '../lib/shadows'
import type { SunPos } from '../lib/sun'

export interface ShadowRequest {
  id: string
  buildings: BuildingInput[]
  sun: SunPos
  origin: { lat: number; lon: number }
  clip?: [number, number, number, number]
}
export interface ShadowResponse {
  id: string
  coordinates: number[][][][]
  ms: number
}

self.onmessage = (e: MessageEvent<ShadowRequest>) => {
  const { id, buildings, sun, origin, clip } = e.data
  const t0 = performance.now()
  const coordinates = computeShadows(buildings, sun, origin, clip)
  self.postMessage({
    id,
    coordinates,
    ms: Math.round(performance.now() - t0),
  } satisfies ShadowResponse)
}
