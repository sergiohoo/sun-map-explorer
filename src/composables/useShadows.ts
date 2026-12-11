import type { Map as MlMap, GeoJSONSource } from 'maplibre-gl'
import { onBeforeUnmount, ref, shallowRef, watch, type Ref, type ShallowRef } from 'vue'
import type { BuildingInput } from '../lib/shadows'
import { useAppStore } from '../stores/app'
import type { ShadowRequest, ShadowResponse } from '../workers/shadow.worker'
import { sunPosition } from '../lib/sun'
import { zonedToInstant, zoneFor } from '../lib/tz'
import { useSunInfo } from './useSunInfo'

export type ShadowStatus = 'idle' | 'computing' | 'ready' | 'night' | 'lowzoom' | 'error'

const SOURCE = 'shadows'
const LAYER = 'shadows-fill'
const MIN_ZOOM = 14
const PAD_DEG = 0.003 // ~330 m: buildings just outside the view still cast shadows into it
// Fewer buildings on low-core (typically mid-range phone) devices keeps recomputation snappy.
const MAX_BUILDINGS = (navigator.hardwareConcurrency ?? 8) <= 4 ? 1200 : 2500
const CACHE_MAX = 300

const empty: GeoJSON.FeatureCollection = { type: 'FeatureCollection', features: [] }

type Bounds = [number, number, number, number]
export interface SceneInfo {
  buildings: BuildingInput[]
  origin: { lat: number; lon: number }
  /** Padded view box the buildings were collected from; shadows are clipped to it. */
  bounds: Bounds
  key: string
}

const inside = (b: Bounds, lat: number, lon: number) =>
  lon >= b[0] && lon <= b[2] && lat >= b[1] && lat <= b[3]

export function useShadows(map: ShallowRef<MlMap | undefined>, ready: Ref<boolean>) {
  const store = useAppStore()
  const { sun } = useSunInfo()
  const status = ref<ShadowStatus>('idle')
  const stats = shallowRef({ buildings: 0, ms: 0, cached: false })
  /** Geometry currently drawn (lng/lat MultiPolygon coordinates), for analyses such as nearest shadow. */
  const shadowGeometry = shallowRef<number[][][][]>([])

  let worker: Worker | undefined
  let busy = false
  let pending: ShadowRequest | null = null
  let lastDrawn = ''
  let scene: SceneInfo | undefined
  const cache = new globalThis.Map<string, { coordinates: number[][][][]; ms: number }>()
  const waiters = new globalThis.Map<string, (() => void)[]>()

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
    shadowGeometry.value = coordinates
    if (import.meta.env.DEV) {
      // Debug hook for the headless smoke tests: what was drawn, for which time, and where.
      const pts = coordinates.flat(2)
      ;(window as unknown as { __drawn: unknown }).__drawn = {
        time: store.time,
        date: store.date,
        n: coordinates.length,
        bbox: pts.length
          ? [
              Math.min(...pts.map((p) => p[0]!)),
              Math.min(...pts.map((p) => p[1]!)),
              Math.max(...pts.map((p) => p[0]!)),
              Math.max(...pts.map((p) => p[1]!)),
            ]
          : null,
        at: performance.now(),
      }
    }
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

  const keyFor = (date: string, time: string) =>
    `${scene?.key ?? ''}|${store.lat.toFixed(4)},${store.lon.toFixed(4)}|${date}|${time}`
  const currentKey = () => keyFor(store.date, store.time)

  function sunFor(date: string, time: string) {
    const tz = zoneFor(store.lat, store.lon)
    return sunPosition(store.lat, store.lon, zonedToInstant(date, time, tz))
  }

  /** Reads loaded building tiles (deduplicated, tile-cut pieces kept) around the view. */
  function refreshScene() {
    const m = map.value
    if (!m || !ready.value) return
    if (m.getZoom() < MIN_ZOOM) {
      scene = undefined
      update()
      return
    }
    const vb = m.getBounds()
    const bounds: Bounds = [
      vb.getWest() - PAD_DEG,
      vb.getSouth() - PAD_DEG,
      vb.getEast() + PAD_DEG,
      vb.getNorth() + PAD_DEG,
    ]
    const [w, s, e, n] = bounds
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
    scene = {
      buildings,
      origin: { lat: c.lat, lon: c.lng },
      bounds,
      key: `${c.lat.toFixed(3)},${c.lng.toFixed(3)}|${buildings.length}`,
    }
    update()
  }

  function resolveWaiters(id?: string) {
    for (const k of id ? [id] : [...waiters.keys()]) {
      waiters.get(k)?.forEach((r) => r())
      waiters.delete(k)
    }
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
        pending = null
        status.value = 'error'
        resolveWaiters()
      }
      worker.onmessage = (e: MessageEvent<ShadowResponse>) => {
        const { id, coordinates, ms } = e.data
        cache.set(id, { coordinates, ms })
        if (cache.size > CACHE_MAX) cache.delete(cache.keys().next().value!)
        busy = false
        // Results for another place/scene/time are cached but never drawn.
        if (scene && id === currentKey()) {
          lastDrawn = id
          draw(coordinates)
          status.value = 'ready'
          stats.value = { buildings: scene.buildings.length, ms, cached: false }
        }
        resolveWaiters(id)
        if (pending) {
          const next = pending
          pending = null
          if (!cache.has(next.id)) send(next)
          else resolveWaiters(next.id)
        }
      }
    }
    busy = true
    worker.postMessage(req)
  }

  function enqueue(req: ShadowRequest) {
    // Latest request wins: while the worker is busy only the newest pending one is kept.
    if (busy) {
      if (pending && pending.id !== req.id) resolveWaiters(pending.id)
      pending = req
    } else send(req)
  }

  function requestFor(
    date: string,
    time: string,
    sunPos: ReturnType<typeof sunFor>,
  ): ShadowRequest {
    return {
      id: keyFor(date, time),
      buildings: scene!.buildings,
      sun: sunPos,
      origin: scene!.origin,
      clip: scene!.bounds,
    }
  }

  function update() {
    const m = map.value
    if (!m || !ready.value) return
    ensureLayer(m)
    if (m.getZoom() < MIN_ZOOM) {
      status.value = 'lowzoom'
      lastDrawn = ''
      draw([])
      return
    }
    if (!scene) {
      // Waiting for the map to settle (idle) so the new place's building tiles are loaded.
      status.value = 'computing'
      lastDrawn = ''
      draw([])
      return
    }
    if (sun.value.altitude <= 0) {
      status.value = 'night'
      lastDrawn = ''
      draw([])
      return
    }
    const key = currentKey()
    const hit = cache.get(key)
    if (hit) {
      status.value = 'ready'
      if (lastDrawn !== key) {
        lastDrawn = key
        draw(hit.coordinates)
        stats.value = { buildings: scene.buildings.length, ms: hit.ms, cached: true }
      }
      return
    }
    status.value = 'computing'
    enqueue(requestFor(store.date, store.time, sun.value))
  }

  /**
   * Resolves once shadows for (date, time) are in the cache (computing them if needed) without
   * drawing them. Used by "play": show a time only when its shadows are ready.
   */
  function ensure(date: string, time: string): Promise<void> {
    const m = map.value
    if (!m || !ready.value || !scene || m.getZoom() < MIN_ZOOM) return Promise.resolve()
    const sunPos = sunFor(date, time)
    if (sunPos.altitude <= 0) return Promise.resolve()
    const key = keyFor(date, time)
    if (cache.has(key)) return Promise.resolve()
    return new Promise<void>((resolve) => {
      waiters.set(key, [...(waiters.get(key) ?? []), resolve])
      enqueue(requestFor(date, time, sunPos))
    })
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
    // Don't wait for 'idle' (it also waits for glyphs, sprites and every other layer): as soon as
    // the building tiles of the view are in, compute. 'idle' still runs and corrects if more arrive.
    let t: ReturnType<typeof setTimeout> | undefined
    m.on('sourcedata', (e) => {
      if (e.sourceId !== 'openmaptiles' || !e.isSourceLoaded) return
      clearTimeout(t)
      t = setTimeout(() => {
        if (!m.isMoving() && m.isSourceLoaded('openmaptiles')) refreshScene()
      }, 120)
    })
    refreshScene()
  })
  // A scene belongs to the place it was collected for: if the user picks a place outside it, drop
  // it so nothing is computed with the old buildings until the map settles (idle) there. Merely
  // panning away keeps working: refreshScene() builds a new scene for wherever the view ends up.
  watch(
    () => [store.lat, store.lon],
    () => {
      if (scene && !inside(scene.bounds, store.lat, store.lon)) scene = undefined
    },
  )
  watch(
    () => [store.date, store.time, store.lat, store.lon],
    () => {
      const m = map.value
      if (m && ready.value) applyLight(m)
      update()
    },
  )

  onBeforeUnmount(() => worker?.terminate())

  return { status, stats, ensure, shadowGeometry, getScene: () => scene }
}

function polygonsOf(f: { geometry: { type: string; coordinates?: unknown } }): number[][][][] {
  const g = f.geometry
  if (g.type === 'Polygon') return [g.coordinates as number[][][]]
  if (g.type === 'MultiPolygon') return g.coordinates as number[][][][]
  return []
}
