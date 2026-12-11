# Estado

## Fase 1: base, ubicación y 3D — aprobada tras tu prueba de humo

**Hecho**

- Vite + Vue 3 + TS + Pinia + vue-i18n; MapLibre con OpenFreeMap `liberty` (pitch 58°, edificios 3D por `render_height` / `render_min_height` mediante la capa `building-3d` del estilo).
- Ubicación: buscador Photon (debounce 400 ms, cancela peticiones obsoletas), coordenadas "lat, lon" con validación, clic largo / clic derecho en el mapa, botón "usar el centro del mapa" y 5 lugares predefinidos.
- Estado en URL: `?lat=&lon=&z=&date=&time=&lang=` (se restaura al abrir y se actualiza con `replaceState`).
- i18n ES/EN/AR ya cableado (AR pone `dir="rtl"`); las cadenas de fases 2–3 se añaden luego.
- Lint, formato, 5 tests y build en verde; el worker de MapLibre se emite en `dist/assets`.

**Lugares predefinidos: verificado con datos reales** (teselas z14 de OpenFreeMap, `render_height`):

| Lugar                                                                                                                  | Edificios | Mediana | Máx.  |
| ---------------------------------------------------------------------------------------------------------------------- | --------- | ------- | ----- |
| Nueva York                                                                                                             | 1537      | 60 m    | 444 m |
| Barcelona                                                                                                              | 58        | 35 m    | 110 m |
| Santiago                                                                                                               | 94        | 59 m    | 300 m |
| Dubái                                                                                                                  | 254       | 121 m   | 828 m |
| Minneapolis                                                                                                            | 186       | 42 m    | 241 m |
| Los cinco tienen alturas; ninguno se cambió. (Barcelona tiene pocos polígonos en esa tesela; se revisará visualmente.) |

**Cómo probar**: `npm run dev` → http://localhost:5173/

1. Escribir "Plaza de Armas, Santiago" y elegir la sugerencia → vuela con edificios 3D.
2. Pegar `40.758, -73.985` → Times Square.
3. Recargar → mismo lugar (la URL se actualiza).

**Límites conocidos**

- NO he hecho prueba en navegador real (solo build/lint/tests); la verificación visual queda para ti o Claude en Chrome.
- `scripts/check-worker.sh` no corre en este PowerShell (bash=WSL sin distro); la CI sí lo ejecuta. Verificado a mano que el worker sale en `dist/assets`.
- La carpeta del radar es `demo-radar` (el remoto es `weather-radar-maplibre`); de ahí se copió la base.

## Correcciones tras tu prueba de la Fase 1 (hechas)

1. **Buscador**: `lang` solo se envía a Photon para en/de/fr; en es/ar se omite. Errores distintos para red vs HTTP (mensajes propios ES/EN/AR). Test unitario de `buildPhotonUrl` (es, ar, en). Verificado en Chrome real: "Plaza de Armas, Santiago" devuelve sugerencias.
2. **RTL**: en árabe los controles de zoom/brújula pasan a `top-left` (el panel queda a la derecha).
3. **Coordenadas**: el campo se sincroniza con el lugar elegido (búsqueda, predefinido, clic largo).

## Fase 2: sol y sombras — código completo; prueba en Chrome headless OK, falta tu prueba de humo

**Hecho**

- Panel "Fecha y hora": fecha, deslizador de 10 min entre amanecer y atardecer **locales**, reproducir/pausar el día (400 ms por paso).
- Indicador: azimut, altitud, amanecer, atardecer. Zona horaria **exacta** con `tz-lookup` (offline) + `Intl` (incluye horario de verano); se muestra p. ej. `America/New_York (UTC−4)`. No hubo que recurrir a la aproximación por longitud.
- Luz de MapLibre (`anchor: 'map'`, posición `[1.5, azimut, 90 − altitud]`), con tono cálido y menos intensidad con el sol bajo.
- Motor de sombras en Web Worker (`src/lib/shadows.ts`, `src/workers/shadow.worker.ts`): edificios de `querySourceFeatures` (deduplicados por id o por forma; filtro `hide_3d` igual que la capa 3D), largo = altura / tan(altitud) con tope 10×, sombra = huella barrida (huella en la base + huella en el techo + un paralelogramo por arista, con huecos/patios), unión de todo y capa semitransparente bajo los edificios. Soporta `render_min_height`. De noche: sin sombras y aviso.
- Caché por (escena, lugar, fecha, hora): volver a una hora es instantáneo. Solo se encola la petición más reciente mientras el worker trabaja.
- 20 tests (conversión de zona/hora, posición del sol, geometría de sombras: dirección N/E/O, barrido diagonal, partes flotantes, tope, noche).

**Hallazgos importantes**

- **SunCalc instalado es la 2.x**: ya devuelve grados medidos desde el norte (no radianes desde el sur como la 1.x del ticket), así que NO se convierte nada. Hay un test que fija la convención (Midtown, mediodía solar del 21-jun: azimut ≈ 180°, altitud ≈ 72,7°) para que un cambio de versión falle de inmediato.
- `polygon-clipping` (el motor que usa Turf para union) lanzó "Unable to find segment in SweepLine tree" con geometría real. Se corrigió ajustando coordenadas a 1 cm y con respaldo (si falla una unión, se devuelven las piezas sin fusionar). Si el worker muere, el panel muestra un error en vez de quedarse en "Calculando".
- Uso `polygon-clipping` directamente (unión jerárquica) en vez de `turf.union`; Turf se usa en la Fase 3.

**Medidas (Chrome headless con render por software, mi PC)**

- Barcelona (Eixample), 21-jun, zoom 17, 2500 edificios: 1,3–1,9 s por hora nueva dentro del worker; la interfaz no se bloquea. Tras eso, vuelta a esa hora: instantánea (caché).
- Revisé capturas: 09:00 sombras hacia el oeste, 13:00 cortas, 17:00 hacia el este.
- Con ≤ 4 núcleos (gama media) el tope baja de 2500 a 1200 edificios.
- **No medí** CPU ×4 ni teléfono real: esa prueba de fluidez queda para ti (criterio de la fase). Si se ve lento, la mejora sería precalcular horas vecinas durante "reproducir".

**Límites**

- Solo edificios de zoom ≥ 14 (OpenFreeMap sirve edificios hasta z14); a menos zoom aparece un aviso.
- Sombras en el suelo plano; no árboles, toldos ni relieve.
- Los bordes de edificios cortados por tesela se unen en la unión; en teselas muy grandes puede verse alguna junta.
- El deslizador se limita a amanecer–atardecer; la hora de la URL se ajusta a ese rango.
- Bundle principal ~1,3 MB (MapLibre + tz-lookup): se revisará en la Fase 4 (Lighthouse).

**Cómo probar**: http://127.0.0.1:5173/

- Midtown: abrir `?lat=40.758&lon=-73.9855&z=17&date=2026-06-21&time=09:00`, inclinar a 0° con la brújula y mover el deslizador 9:00 → 17:00.
- Polo norte (`?lat=78.22&lon=15.63&date=2026-12-21`): aviso de noche.

## Siguiente: Fase 3 (análisis)
