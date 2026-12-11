import type { Map as MlMap } from 'maplibre-gl'
import { onBeforeUnmount, onMounted, ref, shallowRef, watch, type Ref, type ShallowRef } from 'vue'
import { GeoJsonError, parseGeoJson, type GeoKind } from '../lib/geojson'

const SRC = 'user-geojson'
const IDS = ['user-fill', 'user-outline', 'user-line', 'user-point']

export interface ImportedLayer {
  name: string
  count: number
  kinds: GeoKind[]
}

/** Drag & drop (or file picker) import. The file is read locally and never uploaded. */
export function useGeoImport(map: ShallowRef<MlMap | undefined>, ready: Ref<boolean>) {
  const layer = shallowRef<ImportedLayer | null>(null)
  const visible = ref(true)
  const error = ref<GeoJsonError['code'] | 'read' | null>(null)
  const dragging = ref(false)
  let dragDepth = 0

  function removeLayers(m: MlMap) {
    for (const id of IDS) if (m.getLayer(id)) m.removeLayer(id)
    if (m.getSource(SRC)) m.removeSource(SRC)
  }

  function add(m: MlMap, data: GeoJSON.FeatureCollection) {
    removeLayers(m)
    m.addSource(SRC, { type: 'geojson', data })
    const isPoly = ['in', ['geometry-type'], ['literal', ['Polygon', 'MultiPolygon']]] as never
    const isLine = [
      'in',
      ['geometry-type'],
      ['literal', ['LineString', 'MultiLineString']],
    ] as never
    const isPoint = ['in', ['geometry-type'], ['literal', ['Point', 'MultiPoint']]] as never
    m.addLayer({
      id: 'user-fill',
      type: 'fill',
      source: SRC,
      filter: isPoly,
      paint: { 'fill-color': '#0f766e', 'fill-opacity': 0.35 },
    })
    m.addLayer({
      id: 'user-outline',
      type: 'line',
      source: SRC,
      filter: isPoly,
      paint: { 'line-color': '#0f766e', 'line-width': 2 },
    })
    m.addLayer({
      id: 'user-line',
      type: 'line',
      source: SRC,
      filter: isLine,
      paint: { 'line-color': '#7c3aed', 'line-width': 3 },
    })
    m.addLayer({
      id: 'user-point',
      type: 'circle',
      source: SRC,
      filter: isPoint,
      paint: {
        'circle-radius': 6,
        'circle-color': '#be185d',
        'circle-stroke-color': '#fff',
        'circle-stroke-width': 2,
      },
    })
  }

  async function load(file: File) {
    const m = map.value
    if (!m || !ready.value) return
    error.value = null
    let text: string
    try {
      if (file.size > 15 * 1024 * 1024) throw new GeoJsonError('too-big')
      text = await file.text()
    } catch (e) {
      error.value = e instanceof GeoJsonError ? e.code : 'read'
      return
    }
    try {
      const parsed = parseGeoJson(text)
      add(m, parsed.data)
      layer.value = { name: file.name, count: parsed.count, kinds: parsed.kinds }
      visible.value = true
      const [w, s, e, n] = parsed.bounds
      if (w === e && s === n) m.easeTo({ center: [w, s], zoom: Math.max(m.getZoom(), 16) })
      else
        m.fitBounds(
          [
            [w, s],
            [e, n],
          ],
          { padding: 60, maxZoom: 18, duration: 800 },
        )
    } catch (e) {
      error.value = e instanceof GeoJsonError ? e.code : 'invalid-json'
    }
  }

  function remove() {
    const m = map.value
    if (m) removeLayers(m)
    layer.value = null
    error.value = null
  }

  watch(visible, (v) => {
    const m = map.value
    if (!m || !layer.value) return
    for (const id of IDS)
      if (m.getLayer(id)) m.setLayoutProperty(id, 'visibility', v ? 'visible' : 'none')
  })

  const hasFiles = (e: DragEvent) => !!e.dataTransfer?.types.includes('Files')
  const onEnter = (e: DragEvent) => {
    if (!hasFiles(e)) return
    e.preventDefault()
    dragDepth++
    dragging.value = true
  }
  const onOver = (e: DragEvent) => {
    if (hasFiles(e)) e.preventDefault()
  }
  const onLeave = (e: DragEvent) => {
    if (!hasFiles(e)) return
    dragDepth = Math.max(0, dragDepth - 1)
    if (dragDepth === 0) dragging.value = false
  }
  const onDrop = (e: DragEvent) => {
    if (!hasFiles(e)) return
    e.preventDefault()
    dragDepth = 0
    dragging.value = false
    const f = e.dataTransfer?.files[0]
    if (f) void load(f)
  }
  onMounted(() => {
    window.addEventListener('dragenter', onEnter)
    window.addEventListener('dragover', onOver)
    window.addEventListener('dragleave', onLeave)
    window.addEventListener('drop', onDrop)
  })
  onBeforeUnmount(() => {
    window.removeEventListener('dragenter', onEnter)
    window.removeEventListener('dragover', onOver)
    window.removeEventListener('dragleave', onLeave)
    window.removeEventListener('drop', onDrop)
  })

  return { layer, visible, error, dragging, load, remove }
}
