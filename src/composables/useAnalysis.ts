import type * as maplibregl from 'maplibre-gl'
import { ml } from '../lib/maplibre'
import { onBeforeUnmount, ref, shallowRef, watch, type Ref, type ShallowRef } from 'vue'
import { buildSamples } from '../lib/samples'
import type { Slot } from '../lib/sunHours'
import { zoneFor } from '../lib/tz'
import { useAppStore } from '../stores/app'
import { useToolsStore } from '../stores/tools'
import type { AnalysisRequest, AnalysisResponse } from '../workers/analysis.worker'
import type { SceneInfo } from './useShadows'

export type PointStatus = 'idle' | 'computing' | 'ready' | 'outside' | 'noscene' | 'error'
export type GridStatus = 'idle' | 'computing' | 'ready' | 'toobig' | 'outside' | 'noscene' | 'error'

export const MAX_GRID_M = 300
const GRID_CELL_M = 10
const GRID_SOURCE = 'sunmap'
const GRID_LAYER = 'sunmap-fill'

const empty: GeoJSON.FeatureCollection = { type: 'FeatureCollection', features: [] }
const inside = (b: [number, number, number, number], lat: number, lon: number) =>
  lon >= b[0] && lon <= b[2] && lat >= b[1] && lat <= b[3]

/** Sun hours at a tapped point and the optional sun-hours grid, both computed in a worker. */
export function useAnalysis(
  map: ShallowRef<maplibregl.Map | undefined>,
  ready: Ref<boolean>,
  getScene: () => SceneInfo | undefined,
) {
  const store = useAppStore()
  const tools = useToolsStore()

  const pointStatus = ref<PointStatus>('idle')
  const slots = shallowRef<Slot[]>([])
  const onRoof = ref(false)
  const window_ = ref({ startMin: 0, endMin: 0 })
  const gridStatus = ref<GridStatus>('idle')
  const gridInfo = ref({ cells: 0, maxHours: 0, ms: 0, size: 0 })

  let worker: Worker | undefined
  let pointId = 0
  let gridId = 0
  let marker: maplibregl.Marker | undefined

  function getWorker(): Worker {
    if (worker) return worker
    worker = new Worker(new URL('../workers/analysis.worker.ts', import.meta.url), {
      type: 'module',
    })
    worker.onerror = (ev) => {
      console.error('analysis worker failed', ev.message)
      worker?.terminate()
      worker = undefined
      if (pointStatus.value === 'computing') pointStatus.value = 'error'
      if (gridStatus.value === 'computing') gridStatus.value = 'error'
    }
    worker.onmessage = (e: MessageEvent<AnalysisResponse>) => {
      const r = e.data
      if (r.type === 'point') {
        if (r.id !== pointId) return // superseded by a newer request
        slots.value = r.slots
        onRoof.value = r.onRoof
        pointStatus.value = 'ready'
      } else {
        if (r.id !== gridId) return
        drawGrid(r.cells)
        gridInfo.value = {
          ...gridInfo.value,
          cells: r.cells.length,
          maxHours: Math.max(0, ...r.cells.map((c) => c.hours)),
          ms: r.ms,
        }
        gridStatus.value = 'ready'
      }
    }
    return worker
  }

  function runPoint() {
    // Plain copy: reactive proxies cannot be posted to a worker.
    const p = tools.point ? { lat: tools.point.lat, lon: tools.point.lon } : null
    if (!p) {
      pointStatus.value = 'idle'
      return
    }
    const scene = getScene()
    if (!scene) {
      pointStatus.value = 'noscene'
      return
    }
    if (!inside(scene.bounds, p.lat, p.lon)) {
      pointStatus.value = 'outside'
      return
    }
    const tz = zoneFor(store.lat, store.lon)
    const { samples, startMin, endMin } = buildSamples(store.date, p.lat, p.lon, tz)
    window_.value = { startMin, endMin }
    pointStatus.value = 'computing'
    const req: AnalysisRequest = {
      type: 'point',
      id: ++pointId,
      point: p,
      buildings: scene.buildings,
      samples,
    }
    getWorker().postMessage(req)
  }

  function ensureGridLayer(m: maplibregl.Map) {
    if (m.getSource(GRID_SOURCE)) return
    m.addSource(GRID_SOURCE, { type: 'geojson', data: empty })
    m.addLayer(
      {
        id: GRID_LAYER,
        type: 'fill',
        source: GRID_SOURCE,
        paint: { 'fill-color': gridColor(12), 'fill-opacity': 0.7 },
      },
      m.getLayer('building-3d') ? 'building-3d' : undefined,
    )
  }

  /** Dark blue (no sun) to light yellow (most sun); the scale ends at the day length. */
  function gridColor(maxH: number): maplibregl.ExpressionSpecification {
    const top = Math.max(1, maxH)
    return [
      'interpolate',
      ['linear'],
      ['get', 'hours'],
      0,
      '#1b2a5e',
      top * 0.33,
      '#5b6fb5',
      top * 0.66,
      '#e8a33a',
      top,
      '#fff3a8',
    ]
  }

  function drawGrid(cells: { lon: number; lat: number; hours: number }[]) {
    const m = map.value
    if (!m) return
    ensureGridLayer(m)
    const kx = 111_320 * Math.cos((gridCenter.lat * Math.PI) / 180)
    const dx = GRID_CELL_M / 2 / kx
    const dy = GRID_CELL_M / 2 / 111_320
    const features = cells.map<GeoJSON.Feature>((c) => ({
      type: 'Feature',
      properties: { hours: Math.round(c.hours * 100) / 100 },
      geometry: {
        type: 'Polygon',
        coordinates: [
          [
            [c.lon - dx, c.lat - dy],
            [c.lon + dx, c.lat - dy],
            [c.lon + dx, c.lat + dy],
            [c.lon - dx, c.lat + dy],
            [c.lon - dx, c.lat - dy],
          ],
        ],
      },
    }))
    ;(m.getSource(GRID_SOURCE) as maplibregl.GeoJSONSource).setData({
      type: 'FeatureCollection',
      features,
    })
    m.setPaintProperty(GRID_LAYER, 'fill-color', gridColor(Math.ceil(dayHours)))
  }

  let gridCenter = { lat: 0, lon: 0 }
  let dayHours = 12

  function runGrid(size: number) {
    if (size > MAX_GRID_M || size < GRID_CELL_M) {
      gridStatus.value = 'toobig'
      return
    }
    const m = map.value
    const scene = getScene()
    if (!m || !scene) {
      gridStatus.value = 'noscene'
      return
    }
    const c = tools.point
      ? { lat: tools.point.lat, lon: tools.point.lon }
      : { lat: m.getCenter().lat, lon: m.getCenter().lng }
    if (!inside(scene.bounds, c.lat, c.lon)) {
      gridStatus.value = 'outside'
      return
    }
    const tz = zoneFor(store.lat, store.lon)
    const { samples, startMin, endMin } = buildSamples(store.date, c.lat, c.lon, tz)
    dayHours = (endMin - startMin) / 60
    gridCenter = c
    gridInfo.value = { cells: 0, maxHours: 0, ms: 0, size }
    gridStatus.value = 'computing'
    const req: AnalysisRequest = {
      type: 'grid',
      id: ++gridId,
      center: c,
      size,
      cell: GRID_CELL_M,
      buildings: scene.buildings,
      samples,
    }
    getWorker().postMessage(req)
  }

  function clearGrid() {
    gridId++
    gridStatus.value = 'idle'
    const m = map.value
    if (m?.getSource(GRID_SOURCE))
      (m.getSource(GRID_SOURCE) as maplibregl.GeoJSONSource).setData(empty)
  }

  function placeMarker() {
    const m = map.value
    const p = tools.point
    if (!m || !p) {
      marker?.remove()
      marker = undefined
      return
    }
    if (!marker) {
      const el = document.createElement('div')
      el.className = 'point-marker'
      marker = new (ml().Marker)({ element: el })
    }
    marker.setLngLat([p.lon, p.lat]).addTo(m)
  }

  watch(ready, (r) => {
    const m = map.value
    if (!r || !m) return
    ensureGridLayer(m)
    m.on('click', (e) => {
      if (tools.mode !== 'analyze') return
      tools.point = { lat: e.lngLat.lat, lon: e.lngLat.lng }
    })
  })
  watch(
    () => tools.point,
    () => {
      placeMarker()
      runPoint()
    },
  )
  // New day or place: recompute the tapped point and drop a grid that no longer applies.
  watch(
    () => [store.date, store.lat, store.lon],
    () => {
      runPoint()
      if (gridStatus.value === 'ready') clearGrid()
    },
  )

  onBeforeUnmount(() => {
    worker?.terminate()
    marker?.remove()
  })

  return {
    pointStatus,
    slots,
    onRoof,
    window: window_,
    gridStatus,
    gridInfo,
    runGrid,
    clearGrid,
    rerunPoint: runPoint,
  }
}
