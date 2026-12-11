import type { Map as MlMap, GeoJSONSource } from 'maplibre-gl'
import { computed, ref, watch, type Ref, type ShallowRef } from 'vue'
import { pathLengthMeters, polygonAreaM2 } from '../lib/measure'
import { useToolsStore } from '../stores/tools'

const SRC = 'measure'
const empty: GeoJSON.FeatureCollection = { type: 'FeatureCollection', features: [] }
type LngLat = [number, number]

/** Multi-segment distance and polygon area measuring; clicks are routed here by `tools.mode`. */
export function useMeasure(map: ShallowRef<MlMap | undefined>, ready: Ref<boolean>) {
  const tools = useToolsStore()
  const pts = ref<LngLat[]>([])

  const distance = computed(() => (tools.mode === 'distance' ? pathLengthMeters(pts.value) : 0))
  const areaM2 = computed(() => (tools.mode === 'area' ? polygonAreaM2(pts.value) : 0))
  // For the area tool, also report the outline length.
  const perimeter = computed(() =>
    tools.mode === 'area' && pts.value.length >= 3
      ? pathLengthMeters([...pts.value, pts.value[0]!])
      : 0,
  )

  function addLayers(m: MlMap) {
    m.addSource(SRC, { type: 'geojson', data: empty })
    m.addLayer({
      id: 'measure-fill',
      type: 'fill',
      source: SRC,
      filter: ['==', ['geometry-type'], 'Polygon'],
      paint: { 'fill-color': '#c2410c', 'fill-opacity': 0.25 },
    })
    m.addLayer({
      id: 'measure-line',
      type: 'line',
      source: SRC,
      filter: ['in', ['geometry-type'], ['literal', ['LineString', 'Polygon']]],
      paint: { 'line-color': '#c2410c', 'line-width': 3 },
    })
    m.addLayer({
      id: 'measure-pts',
      type: 'circle',
      source: SRC,
      filter: ['==', ['geometry-type'], 'Point'],
      paint: {
        'circle-radius': 6,
        'circle-color': '#fff',
        'circle-stroke-color': '#c2410c',
        'circle-stroke-width': 3,
      },
    })
  }

  function draw() {
    const m = map.value
    const src = m?.getSource(SRC) as GeoJSONSource | undefined
    if (!src) return
    const f: GeoJSON.Feature[] = pts.value.map((p) => ({
      type: 'Feature',
      properties: {},
      geometry: { type: 'Point', coordinates: p },
    }))
    if (tools.mode === 'distance' && pts.value.length >= 2)
      f.push({
        type: 'Feature',
        properties: {},
        geometry: { type: 'LineString', coordinates: pts.value },
      })
    if (tools.mode === 'area' && pts.value.length >= 3)
      f.push({
        type: 'Feature',
        properties: {},
        geometry: { type: 'Polygon', coordinates: [[...pts.value, pts.value[0]!]] },
      })
    else if (tools.mode === 'area' && pts.value.length === 2)
      f.push({
        type: 'Feature',
        properties: {},
        geometry: { type: 'LineString', coordinates: pts.value },
      })
    src.setData({ type: 'FeatureCollection', features: f })
  }

  watch(ready, (r) => {
    const m = map.value
    if (!r || !m) return
    addLayers(m)
    m.on('click', (e) => {
      if (tools.mode === 'analyze') return
      pts.value = [...pts.value, [e.lngLat.lng, e.lngLat.lat]]
    })
  })
  watch(
    () => tools.mode,
    (mode) => {
      pts.value = []
      const m = map.value
      if (!m) return
      m.getCanvas().style.cursor = mode === 'analyze' ? '' : 'crosshair'
      // Double-click would zoom while the user taps vertices quickly.
      if (mode === 'analyze') m.doubleClickZoom.enable()
      else m.doubleClickZoom.disable()
    },
  )
  watch(pts, draw)
  watch(() => tools.mode, draw)

  return {
    pts,
    distance,
    areaM2,
    perimeter,
    undo: () => (pts.value = pts.value.slice(0, -1)),
    clear: () => (pts.value = []),
  }
}
