import type * as maplibregl from 'maplibre-gl'
import { ml } from '../lib/maplibre'
import { computed, onBeforeUnmount, ref, watch, type Ref, type ShallowRef } from 'vue'
import { nearestShadow, type NearestShadow } from '../lib/nearest'
import { useAppStore } from '../stores/app'
import { useToolsStore } from '../stores/tools'
import type { SceneInfo, ShadowStatus } from './useShadows'

export type GpsStatus = 'idle' | 'asking' | 'denied' | 'unavailable' | 'error'

const SRC = 'nearest'
const empty: GeoJSON.FeatureCollection = { type: 'FeatureCollection', features: [] }

/** Nearest shadow polygon from the tapped point or from the phone's location. */
export function useNearest(
  map: ShallowRef<maplibregl.Map | undefined>,
  ready: Ref<boolean>,
  shadowGeometry: Ref<number[][][][]>,
  shadowStatus: Ref<ShadowStatus>,
  getScene: () => SceneInfo | undefined,
) {
  const store = useAppStore()
  const tools = useToolsStore()
  const gps = ref<GpsStatus>('idle')
  let userMarker: maplibregl.Marker | undefined

  const start = computed(() =>
    tools.nearestFrom === 'gps'
      ? tools.userPoint
      : tools.nearestFrom === 'point'
        ? tools.point
        : null,
  )

  type Result =
    | { kind: 'idle' }
    | { kind: 'night' }
    | { kind: 'wait' }
    | { kind: 'outside' }
    | { kind: 'none' }
    | { kind: 'found'; r: NearestShadow }

  const result = computed<Result>(() => {
    const s = start.value
    if (!s) return { kind: 'idle' }
    if (shadowStatus.value === 'night') return { kind: 'night' }
    if (shadowStatus.value !== 'ready') return { kind: 'wait' }
    const sc = getScene()
    if (
      sc &&
      (s.lon < sc.bounds[0] || s.lon > sc.bounds[2] || s.lat < sc.bounds[1] || s.lat > sc.bounds[3])
    )
      return { kind: 'outside' }
    const r = nearestShadow(shadowGeometry.value, [s.lon, s.lat])
    if (!r) return { kind: 'none' }
    // A "closest edge" lying on the clip box is an artefact of the visible area, not a real shadow.
    if (sc && !r.inShadow) {
      const [w, so, e, n] = sc.bounds
      const eps = 1e-6
      const [x, y] = r.target
      if (
        Math.abs(x - w) < eps ||
        Math.abs(x - e) < eps ||
        Math.abs(y - so) < eps ||
        Math.abs(y - n) < eps
      )
        return { kind: 'none' }
    }
    return { kind: 'found', r }
  })

  function draw() {
    const m = map.value
    if (!m || !ready.value) return
    if (!m.getSource(SRC)) {
      m.addSource(SRC, { type: 'geojson', data: empty })
      m.addLayer({
        id: 'nearest-line',
        type: 'line',
        source: SRC,
        filter: ['==', ['geometry-type'], 'LineString'],
        paint: { 'line-color': '#0b3d91', 'line-width': 4, 'line-dasharray': [2, 1.5] },
      })
      m.addLayer({
        id: 'nearest-target',
        type: 'circle',
        source: SRC,
        filter: ['==', ['geometry-type'], 'Point'],
        paint: {
          'circle-radius': 7,
          'circle-color': '#0b3d91',
          'circle-stroke-color': '#fff',
          'circle-stroke-width': 2,
        },
      })
    }
    const s = start.value
    const r = result.value
    const features: GeoJSON.Feature[] = []
    if (s && r.kind === 'found' && !r.r.inShadow) {
      features.push({
        type: 'Feature',
        properties: {},
        geometry: { type: 'LineString', coordinates: [[s.lon, s.lat], r.r.target] },
      })
      features.push({
        type: 'Feature',
        properties: {},
        geometry: { type: 'Point', coordinates: r.r.target },
      })
    }
    ;(m.getSource(SRC) as maplibregl.GeoJSONSource).setData({ type: 'FeatureCollection', features })
  }

  function locate() {
    if (!('geolocation' in navigator)) {
      gps.value = 'unavailable'
      return
    }
    gps.value = 'asking'
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        gps.value = 'idle'
        tools.userPoint = { lat: pos.coords.latitude, lon: pos.coords.longitude }
        tools.nearestFrom = 'gps'
        // Move the chosen place to the phone so buildings and shadows are loaded around it.
        store.setPlace(pos.coords.latitude, pos.coords.longitude, 17)
      },
      (err) => {
        gps.value = err.code === err.PERMISSION_DENIED ? 'denied' : 'error'
      },
      { enableHighAccuracy: true, timeout: 15_000, maximumAge: 30_000 },
    )
  }

  function fromPoint() {
    tools.nearestFrom = 'point'
  }

  watch([result, start], draw)
  watch(
    () => tools.userPoint,
    (p) => {
      const m = map.value
      if (!m || !p) return
      if (!userMarker) {
        const el = document.createElement('div')
        el.className = 'gps-marker'
        userMarker = new (ml().Marker)({ element: el })
      }
      userMarker.setLngLat([p.lon, p.lat]).addTo(m)
    },
  )
  onBeforeUnmount(() => userMarker?.remove())

  return { result, gps, locate, fromPoint, start }
}
