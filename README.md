# Sun & Shade Map Explorer

A serverless portfolio demo that shows, for **any place in the world**, 3D buildings, the sun position and the **shadows they cast** at any date and time, plus a set of analysis tools clients of mapping products commonly ask for. No backend, no API keys.

**Live demo: <https://sergiohoo.github.io/sun-map-explorer/>**

![Barcelona (Eixample), top-down view with shadows at 09:00 on 21 June](docs/screenshot-shadows.png)

| Sun-hours map (300 × 300 m, 10 m cells)                          | Arabic (RTL) on mobile                                                       |
| ---------------------------------------------------------------- | ---------------------------------------------------------------------------- |
| ![Sun-hours map in Barcelona](docs/screenshot-sun-hours-map.png) | ![Arabic right-to-left interface on a phone](docs/screenshot-arabic-rtl.png) |

## What it demonstrates

1. **Pick a location**: search box (Photon), paste `lat, lon`, long-press / right-click the map, or one of 5 presets (New York, Barcelona, Santiago, Dubai, Minneapolis).
2. **3D buildings** extruded from OpenStreetMap heights (`render_height` / `render_min_height`).
3. **Sun position and shadows** for any date/time, in the **local time of the chosen place** (time zone resolved offline from the coordinates, DST included). Play the day and watch shadows rotate.
4. **Shadows as real polygons** (not only a visual effect), computed in a Web Worker and cached per time.
5. **Sun hours at a point**: tap a terrace and get "4 h 30 min of direct sun on 21 June" with a sun/shade day bar.
6. **Sun-hours map**: 10 m grid (up to 300 × 300 m) coloured by hours of sun.
7. **Nearest shade** from a tapped point or from your phone location.
8. **Measuring**: multi-segment distance and polygon area (m, km, m², ha).
9. **GeoJSON import**: drag & drop (or pick) a file, auto-styled by geometry type. It never leaves your browser.
10. **Shareable state in the URL**: `?lat=&lon=&z=&pitch=&date=&time=&lang=`.
11. **Spanish, English and Arabic (RTL)**.

## How shadows are computed

- Sun azimuth/altitude come from [SunCalc](https://github.com/mourner/suncalc) (v2 returns degrees clockwise from north; v1 used radians from south, so a unit test pins the convention).
- Buildings are read from the loaded vector tiles with `querySourceFeatures`, de-duplicated (outlines are cut at tile borders).
- Shadow length is `height / tan(altitude)`, capped at 10× the height when the sun is low. A building's shadow is its footprint **swept** away from the sun between the shadow of its base (`render_min_height`) and of its roof: the union of the two footprint copies plus one parallelogram per edge. All shadows are merged with `polygon-clipping`.
- Sun hours at a point use the equivalent **ray model**: a ray towards the sun is tested against each footprint and its height at that distance. A test checks it against the polygon method. A point on a building is evaluated at its roof height.
- The same approach works with **Mapbox GL JS v3**, which additionally renders native shadows; it needs an access token, so this demo uses MapLibre + OpenFreeMap instead.

## Stack

Vite · Vue 3 · TypeScript · Pinia · vue-i18n · MapLibre GL JS + OpenFreeMap · SunCalc · Turf.js (modules) · polygon-clipping · tz-lookup · Web Workers · Vitest.

## Run it

```bash
npm install
npm run dev        # http://localhost:5173/
npm test           # unit tests
npm run lint && npm run format:check
npm run build && npm run preview
```

Deployment: the GitHub Actions workflow builds with base path `/<repo-name>/` and publishes to GitHub Pages.

## Limitations

- Building **heights come from OpenStreetMap**: some are estimated from levels or missing.
- **No trees, awnings or other objects**; **terrain is assumed flat**.
- Only buildings loaded in view plus ~330 m around are used; with a very low sun, shadows from farther buildings can be missing.
- Buildings are available from zoom 14 (OpenFreeMap tiles).
- Photon is a public service with fair-use limits (debounced and cancelled requests).
- Lighthouse (mobile preset, headless Chrome with software WebGL): Accessibility 100, Best Practices 100, Performance ~60 (Total Blocking Time is dominated by MapLibre's first GL frame); desktop preset: Performance 85.

## License

[MIT](LICENSE). See [ATTRIBUTIONS.md](ATTRIBUTIONS.md) for data and library credits.
