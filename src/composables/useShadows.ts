import type { Map as MlMap, GeoJSONSource } from 'maplibre-gl'
import { onBeforeUnmount, ref, shallowRef, watch, type Ref, type ShallowRef } from 'vue'
import type { BuildingInput } from '../lib/shadows'
import { useAppStore } from '../stores/app'
import type { ShadowRequest, ShadowResponse } from '../workers/shadow.worker'
import { useSunInfo } from './useSunInfo'

export type ShadowStatus = 'idle' | 'computing' | 'ready' | 'night' | 'lowzoom' | 'error'

const SOURCE = 'shadows'
const LAYER = 'shadows-fill'
const MIN_ZOOM = 14
const PAD_DEG = 0.003 // ~330 m: buildings just outside the view still cast shadows into it
// Fewer buildings on low-core (typically mid-range phone) devices keeps recomputation snappy.
const MAX_BUILDINGS = (navigator.hardwareConcurrency ?? 8) <= 4 ? 1200 : 2500
const CACHE_MAX = 300

const empty = { type: 'FeatureCollection', features: [] } as const

export function useShadows(map: ShallowRef<MlMap | undefined>, ready: Ref<boolean>) {
  const store = useAppStore()
  const { sun } = useSunInfo()
  const status = ref<ShadowStatus>('idle')
  const stats = shallowRef({ buildings: 0, ms: 0, cached: false })

  let worker: Worker | undefined
  let busy = false
  let pending: ShadowRequest | null = null
  let sceneKey = ''
  let lastDrawn = ''
  let scene: { buildings: BuildingInput[]; origin: { lat: number; lon: number } } | undefined
  const cache = new globalThis.Map<string, number[][][][]>()

  function ensureLayer(m: MlMap) {
    if (m.getSource(SOURCE)) return
    m.addSource(SOURCE, { type: 'geojson', data: empty })
    m.addLayer(
      {
        id: LAYER,
        type: 'fill',
        source: SOURCE,
        paint: { 'fill-color': '#0d1b3a', 'fill-opacity': 0.38 },
      },
      m.getLayer('building-3d') ? 'building-3d' : undefined,
    )
  }

  function draw(coordinates: number[][][][]) {
    const src = map.value?.getSource(SOURCE) as GeoJSONSource | undefined
    src?.setData(
      coordinates.length
        ? {
            type: 'FeatureCollection',
            features: [
              { type: 'Feature', properties: {}, geometry: { type: 'MultiPolygon', coordinates } },
            ],
          }
        : empty,
    )
  }

  /** Reads loaded building tiles (deduplicated, tile-cut pieces kept) around the view. */
  function refreshScene() {
    const m = map.value
    if (!m || !ready.value) return
    if (m.getZoom() < MIN_ZOOM) {
      scene = undefined
      sceneKey = ''
      return
    }
    const b = m.getBounds()
    const [w, s, e, n] = [
      b.getWest() - PAD_DEG,
      b.getSouth() - PAD_DEG,
      b.getEast() + PAD_DEG,
      b.getNorth() + PAD_DEG,
    ]
    const c = m.getCenter()
    const feats = m.querySourceFeatures('openmaptiles', {
      sourceLayer: 'building',
      filter: ['!', ['has', 'hide_3d']],
    })
    const seen = new Set<string>()
    const found: { b: BuildingInput; d: number }[] = []
    for (const f of feats) {
      const props = f.properties as { render_height?: number; render_min_height?: number }
      const height = Number(props.render_height) || 0
      const minHeight = Number(props.render_min_height) || 0
      if (height <= minHeight) continue
      const polys = polygonsOf(f)
      polys.forEach((rings, i) => {
        const outer = rings[0]
        if (!outer?.length) return
        let inView = false
        for (const p of outer) {
          if (p[0]! >= w && p[0]! <= e && p[1]! >= s && p[1]! <= n) {
            inView = true
            break
          }
        }
        if (!inView) return
        // Features can repeat across overlapping tiles: key by id when present, else by shape.
        const key = `${f.id ?? ''}|${i}|${height}|${minHeight}|${outer.length}|${outer[0]![0]!.toFixed(6)},${outer[0]![1]!.toFixed(6)}`
        if (seen.has(key)) return
        seen.add(key)
        const dx = outer[0]![0]! - c.lng
        const dy = outer[0]![1]! - c.lat
        found.push({ b: { rings, height, minHeight }, d: dx * dx + dy * dy })
      })
    }
    found.sort((a, z) => a.d - z.d)
    const buildings = found.slice(0, MAX_BUILDINGS).map((x) => x.b)
    scene = { buildings, origin: { lat: c.lat, lon: c.lng } }
    sceneKey = `${c.lat.toFixed(3)},${c.lng.toFixed(3)}|${buildings.length}`
    update()
  }

  function send(req: ShadowRequest) {
    if (!worker) {
      worker = new Worker(new URL('../workers/shadow.worker.ts', import.meta.url), {
        type: 'module',
      })
      worker.onerror = (ev) => {
        console.error('shadow worker failed', ev.message)
        worker?.terminate()
        worker = undefined
        busy = false
        status.value = 'error'
      }
      worker.onmessage = (e: MessageEvent<ShadowResponse>) => {
        const { id, coordinates, ms } = e.data
        cache.set(id, coordinates)
        if (cache.size > CACHE_MAX) cache.delete(cache.keys().next().value!)
        busy = false
        if (id === currentKey()) {
          lastDrawn = id
          draw(coordinates)
          status.value = 'ready'
          stats.value = { buildings: scene?.buildings.length ?? 0, ms, cached: false }
        }
        if (pending) {
          const next = pending
          pending = null
          if (!cache.has(next.id)) send(next)
        }
      }
    }
    busy = true
    worker.postMessage(req)
  }

  const currentKey = () =>
    `${sceneKey}|${store.lat.toFixed(4)},${store.lon.toFixed(4)}|${store.date}|${store.time}`

  function update() {
    const m = map.value
    if (!m || !ready.value) return
    ensureLayer(m)
    if (m.getZoom() < MIN_ZOOM || !scene) {
      status.value = 'lowzoom'
      draw([])
      return
    }
    if (sun.value.altitude <= 0) {
      status.value = 'night'
      draw([])
      return
    }
    const key = currentKey()
    const hit = cache.get(key)
    if (hit) {
      if (lastDrawn === key) {
        status.value = 'ready'
        return
      }
      lastDrawn = key
      draw(hit)
      status.value = 'ready'
      stats.value = { buildings: scene.buildings.length, ms: 0, cached: true }
      return
    }
    status.value = 'computing'
    const req: ShadowRequest = {
      id: key,
      buildings: scene.buildings,
      sun: sun.value,
      origin: scene.origin,
    }
    // Latest request wins: while the worker is busy only the newest pending one is kept.
    if (busy) pending = req
    else send(req)
  }

  function applyLight(m: MlMap) {
    const { azimuth, altitude } = sun.value
    const up = altitude > 0
    m.setLight({
      anchor: 'map',
      position: [1.5, azimuth, up ? Math.min(90, 90 - altitude) : 90],
      color: up && altitude < 15 ? '#ffd9a8' : '#ffffff',
      intensity: up ? 0.35 + 0.35 * Math.sin((altitude * Math.PI) / 180) : 0.15,
    })
  }

  watch(ready, (r) => {
    const m = map.value
    if (!r || !m) return
    ensureLayer(m)
    applyLight(m)
    m.on('idle', refreshScene)
    refreshScene()
  })
  watch(
    () => [store.date, store.time, store.lat, store.lon],
    () => {
      const m = map.value
      if (m && ready.value) applyLight(m)
      update()
    },
  )

  onBeforeUnmount(() => worker?.terminate())

  return { status, stats }
}

function polygonsOf(f: { geometry: { type: string; coordinates?: unknown } }): number[][][][] {
  const g = f.geometry
  if (g.type === 'Polygon') return [g.coordinates as number[][][]]
  if (g.type === 'MultiPolygon') return g.coordinates as number[][][][]
  return []
}
