import type * as maplibregl from 'maplibre-gl'
import { onBeforeUnmount, onMounted, shallowRef, watch, type Ref } from 'vue'
import { haversine, JUMP_DISTANCE_M, MAX_FLIGHT_MS } from '../lib/distance'
import { loadMaplibre, ml } from '../lib/maplibre'
import { useAppStore } from '../stores/app'

export const STYLE_URL = 'https://tiles.openfreemap.org/styles/liberty'
const LONG_PRESS_MS = 600
// Phones and high-DPI screens hide aliasing; skipping MSAA saves a lot of GPU/CPU there.
const LOW_POWER = window.devicePixelRatio >= 1.5 || matchMedia('(pointer: coarse)').matches

export function useMap(container: Ref<HTMLElement | null>, markerLabel: Ref<string>) {
  const store = useAppStore()
  const map = shallowRef<maplibregl.Map>()
  const ready = shallowRef(false)
  /** True once the first frame with all visible tiles has been drawn (hides the loading overlay). */
  const loaded = shallowRef(false)
  let marker: maplibregl.Marker | undefined
  let nav: maplibregl.NavigationControl | undefined

  function placeMarker() {
    if (!map.value) return
    if (!marker) {
      const el = document.createElement('div')
      el.className = 'place-marker'
      el.setAttribute('role', 'img')
      marker = new (ml().Marker)({ element: el })
    }
    marker.getElement().setAttribute('aria-label', markerLabel.value)
    marker.setLngLat([store.lon, store.lat]).addTo(map.value)
  }

  function enhanceBuildings(m: maplibregl.Map) {
    // The style already ships a `building-3d` extrusion fed by render_height / render_min_height.
    // Make it opaque and a bit lighter so lighting and (later) shadows read clearly.
    if (m.getLayer('building-3d')) {
      m.setPaintProperty('building-3d', 'fill-extrusion-opacity', 0.95)
      m.setPaintProperty('building-3d', 'fill-extrusion-color', 'hsl(35,10%,86%)')
      m.setLayerZoomRange('building-3d', 14, 24)
    }
  }

  function installLongPress(m: maplibregl.Map) {
    let timer: ReturnType<typeof setTimeout> | undefined
    const cancel = () => clearTimeout(timer)
    const start = (e: maplibregl.MapMouseEvent | maplibregl.MapTouchEvent) => {
      if (
        'originalEvent' in e &&
        'touches' in e.originalEvent &&
        e.originalEvent.touches.length > 1
      )
        return
      cancel()
      timer = setTimeout(() => {
        store.setPlace(e.lngLat.lat, e.lngLat.lng, undefined, false)
      }, LONG_PRESS_MS)
    }
    m.on('mousedown', start)
    m.on('touchstart', start)
    for (const ev of [
      'mouseup',
      'touchend',
      'touchcancel',
      'movestart',
      'zoomstart',
      'dragstart',
    ] as const)
      m.on(ev, cancel)
    m.on('contextmenu', (e) => store.setPlace(e.lngLat.lat, e.lngLat.lng, undefined, false))
  }

  onMounted(async () => {
    if (!container.value) return
    const ML = await loadMaplibre()
    if (!container.value) return
    const m = new ML.Map({
      container: container.value,
      style: STYLE_URL,
      // The style is a fixed, trusted URL; skipping validation saves main-thread time at start-up.
      validateStyle: false,
      center: [store.lon, store.lat],
      zoom: store.zoom,
      pitch: store.pitch,
      maxPitch: 70,
      canvasContextAttributes: { antialias: !LOW_POWER },
      attributionControl: { compact: true },
    })
    map.value = m
    // Handy for manual debugging and the headless smoke test; stripped from production builds.
    if (import.meta.env.DEV) (window as unknown as { __map: maplibregl.Map }).__map = m
    // The panel sits on the end side on desktop, so keep the controls on the opposite corner.
    const placeNav = () => {
      if (nav) m.removeControl(nav)
      nav = new ML.NavigationControl({ visualizePitch: true })
      m.addControl(nav, store.lang === 'ar' ? 'top-left' : 'top-right')
    }
    placeNav()
    watch(() => store.lang, placeNav)
    m.on('load', () => {
      enhanceBuildings(m)
      placeMarker()
      installLongPress(m)
      ready.value = true
    })
    m.on('moveend', () => {
      // Zoom is part of the shared URL; the place itself only changes on explicit selection.
      store.zoom = m.getZoom()
      store.pitch = m.getPitch()
    })
    m.once('idle', () => (loaded.value = true))
  })

  watch(
    () => store.flyRequest,
    () => {
      placeMarker()
      const m = map.value
      if (!m) return
      const c = m.getCenter()
      const target = {
        center: [store.lon, store.lat] as [number, number],
        zoom: Math.max(store.zoom, 15.5),
        pitch: store.pitch,
      }
      // Far destinations: a flight would stream tiles across half the planet (12 s+); just jump.
      if (haversine([c.lng, c.lat], target.center) > JUMP_DISTANCE_M) m.jumpTo(target)
      else m.flyTo({ ...target, maxDuration: MAX_FLIGHT_MS, essential: true })
    },
  )
  watch(() => [store.lat, store.lon], placeMarker)
  watch(markerLabel, placeMarker)

  onBeforeUnmount(() => {
    marker?.remove()
    map.value?.remove()
  })

  function setPitch(p: number) {
    map.value?.easeTo({ pitch: p, duration: 500 })
  }

  function centre() {
    const c = map.value?.getCenter()
    return c ? { lat: c.lat, lon: c.lng } : undefined
  }

  return { map, ready, loaded, centre, setPitch }
}
