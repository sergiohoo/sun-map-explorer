import type * as MapLibre from 'maplibre-gl'

let mod: typeof MapLibre | undefined
let loading: Promise<typeof MapLibre> | undefined

/**
 * MapLibre is ~1 MB: load it on demand so the page shell paints first (better FCP/LCP).
 * Its worker is resolved via `new URL(..., import.meta.url)` at runtime, which Vite cannot see, so
 * it is imported explicitly (`?worker&url`) and the URL handed over.
 */
export function loadMaplibre(): Promise<typeof MapLibre> {
  loading ??= (async () => {
    const [m, w] = await Promise.all([
      import('maplibre-gl'),
      import('maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url'),
      import('maplibre-gl/dist/maplibre-gl.css'),
    ])
    m.setWorkerUrl(w.default)
    mod = m
    return m
  })()
  return loading
}

/** The loaded module; only valid after `loadMaplibre()` resolved (i.e. once a map exists). */
export function ml(): typeof MapLibre {
  if (!mod) throw new Error('MapLibre is not loaded yet')
  return mod
}
