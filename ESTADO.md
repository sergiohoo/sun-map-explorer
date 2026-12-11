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
- La base de configuración (CI, Pages, lint) se copió de mi repo público `weather-radar-maplibre`.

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

### Correcciones de la Fase 2 tras tu prueba (hechas)

1. **Reproducir**: ahora la reproducción la dirige el worker. Antes de mostrar la hora siguiente se calculan (o se leen de la caché) sus sombras (`ensure()` en `useShadows`); solo entonces cambian a la vez el deslizador, la luz y la capa. Intervalo mínimo entre fotogramas: 300 ms; el cálculo del siguiente se solapa con el tiempo en pantalla del actual. Elegí esto en vez de precalcular el día entero para no gastar CPU en horas que quizá no se vean.
2. **Cambio de lugar**: la escena de edificios queda atada al lugar elegido; si el lugar nuevo cae fuera de ella se descarta y el panel dice "Calculando sombras…" hasta que el mapa queda quieto (`idle`) con los teselados nuevos. Los resultados de otro lugar/escena/hora nunca se dibujan. Además las sombras se recortan al área de la escena (vista + 330 m), así que el bbox de la capa siempre cae dentro de la zona cargada.

**Cómo lo verifiqué (Chrome real, render por software):**

- _Reproducir_: 40 s de reproducción en Barcelona, 21-jun, muestreando cada 30 ms la hora del panel contra la hora de la última capa dibujada: 31 fotogramas distintos (13:00→18:00), **0 discrepancias**, intervalo mínimo entre fotogramas 1,1 s (el cálculo manda; con caché sería 300 ms). 3 pasos mantuvieron el mismo bbox porque el recorte al área los iguala; la geometría sí cambia.
- _Cambio de lugar_: Barcelona → clic en "Santiago (Sanhattan)": textos de estado = "Calculando sombras…" → "Sombras de 2251 edificios"; **no** aparece nunca 2500 ni cifras de Barcelona. Única capa dibujada: bbox `-70.6203,-33.4233,-70.5924,-33.3997` (Santiago, no Barcelona) y dentro de la vista + margen.
- Un hallazgo propio durante la prueba: al desplazarse más de ~600 m del lugar elegido la capa desaparecía (la escena se invalidaba por no contener el lugar). Corregido: solo se invalida al **elegir** un lugar nuevo, no al desplazarse.

## Fase 3: análisis para clientes — código completo; prueba en Chrome headless OK, falta tu prueba de humo

Panel con 4 pestañas: **Lugar · Sol · Análisis · Herramientas**.

**Hecho**

- **Horas de sol en un punto** (worker `analysis.worker.ts`): tocar el mapa → muestras cada 15 min entre amanecer y atardecer (a mitad de cada tramo), total "6 h 30 min de sol directo el 21 de junio" y barra del día con tramos sol/sombra (con textos y rayado, no solo color). Se calcula con un modelo de **rayo hacia el sol** (`src/lib/sunHours.ts`) en vez de unir 48 mapas de sombras; hay tests que lo comparan con los polígonos de `computeShadows` (<0,5 % de discrepancia en 3 posiciones del sol). Si el punto está dentro de un edificio se calcula a la altura de su azotea (una terraza en azotea no la sombrea su propio edificio).
- **Mapa de horas de sol**: cuadrícula de 10 m, lado editable (máx. 300 m; aviso si se pasa), centrada en el punto tocado o en el centro del mapa, escala azul→amarillo con leyenda. 900 celdas (300 × 300 m) en ~1,4 s (Barcelona, 21-jun) gracias a descartar edificios que no pueden alcanzar la cuadrícula.
- **Sombra más cercana**: desde el punto tocado o desde la ubicación del teléfono (Geolocation con permiso; si se deniega, aviso claro). Línea punteada + marcador y distancia ("a 8,6 m"); si ya estás en sombra lo dice. Se recalcula al cambiar la hora. Ignora bordes que son solo el límite del área calculada.
- **Medición**: distancia (varios tramos) y área (polígono), m/km y m²/ha, deshacer y limpiar; al salir de la pestaña vuelve el modo "tocar para analizar".
- **Importar GeoJSON**: arrastrar y soltar sobre la ventana o elegir archivo (móvil). Acepta FeatureCollection / Feature / geometría suelta / GeometryCollection; estilo automático (polígonos verde azulado, líneas violeta, puntos magenta), encuadre del mapa, mostrar/ocultar y quitar. Límite 15 MB. Todo local; errores claros (JSON inválido, no es GeoJSON, vacío).
- 37 tests en total (ray vs. polígonos, grilla vs. punto a punto, tz, sol, sombras, nearest, medición, GeoJSON).

**Criterios de la fase — cómo los verifiqué (Chrome headless, Barcelona, 21-jun)**

- _Horas de sol + barra_: tres toques en el Eixample dieron 6 h 30 min, 8 h 15 min y otro tramo con su barra; el formato "N h M min de sol directo el 21 de junio" funciona. **Ojo:** no probé una "terraza" concreta; los puntos eran calles/patios elegidos por coordenadas. Revisa con un punto real tuyo.
- _Medición_: cuadrado de 113 × 113 m (la manzana del Eixample de Cerdà, con calles) clicado en el mapa → **12.818 m² (1,28 ha)**, perímetro 452,9 m. Es la medida de una manzana teórica, no de una manzana concreta de OSM; coincide con lo esperado (≈1,2–1,3 ha). Distancia de 2 tramos de 100 m → **200 m** en total (en la primera pasada el primer clic cayó debajo del panel y solo contó 1 tramo, 100,2 m: fallo de mi script, no de la herramienta; repetido con puntos libres da 200 m).
- _Sombra más cercana_: desde un punto tocado: "Sombra más cercana a 8,6 m (a las 13:00)"; desde la ubicación simulada (`setGeolocation`): "Ya estás en la sombra".
- _Importar_: archivo con polígono + línea + punto → "3 elementos (polígonos, líneas, puntos)", las 4 capas existen, el interruptor las oculta (`visibility: none`), archivo inválido → "El archivo no parece GeoJSON". Consola sin errores.

**Hallazgos / decisiones**

- `@turf/turf` completo se sustituyó por los módulos sueltos (`area`, `length`, `bbox`, `nearest-point-on-line`, `boolean-point-in-polygon`, `helpers`) para no engordar el bundle.
- Los objetos reactivos de Vue no se pueden enviar a un worker (`DataCloneError`): se envían copias planas.
- `vitest` falla con "Cannot read properties of undefined (reading 'config')" si se ejecuta justo mientras el servidor de desarrollo re-optimiza dependencias (tras `npm i`); repetirlo unos segundos después funciona. No es un fallo del código.
- VS Code generó `.github/modernize/` (auto-ignorado por git); se excluyó de ESLint/Prettier para que `npm run lint` pase en local.

**Límites**

- Las horas de sol y la sombra más cercana solo ven edificios de la **zona cargada** (vista + ~330 m); sombras de edificios más lejanos (sol muy bajo) no cuentan.
- Edificios de OSM únicamente: sin árboles, toldos ni relieve. Un punto en la calle junto a un patio puede tener alturas de OSM incompletas.
- Medición geodésica (Turf); la precisión depende del clic.
- La geolocalización real solo se probó simulada en Chrome headless; en móvil necesita HTTPS (GitHub Pages lo cumple) y permiso del usuario.

**Cómo probar**: http://127.0.0.1:5173/?lat=41.3917&lon=2.1649&z=17.5&date=2026-06-21&time=13:00 → pestaña Análisis → tocar el mapa.

## Servidor del puerto 4000 (identificado, no tocado)

PID 23836: `node …\sun-map-explorer\node_modules\vite\bin\vite.js --port=4000`, padre `cmd /c vite --port=4000` (PID 13724), arrancado 10-12-2026 23:14. Es el Vite de **esta** carpeta (`node_modules` de este repo) y sirve el código actual de la rama `feature/sun-map-demo` (comprobado pidiendo `useAnalysis.ts` y `useShadows.ts`, que solo existen aquí). No lo detuve; lo usé para las pruebas. Mi propio `vite` en el 5173 falla por el bloqueo de Vite ("another dev process"), así que **la URL de prueba es http://localhost:4000/**.

## Fase 4: idiomas, pulido y publicación — código completo; probado en Chrome headless; falta tu prueba de humo

**Hecho**

- **Vuelos largos**: destino a más de 200 km → `jumpTo`; si no, `flyTo` con `maxDuration` 3000 ms (`src/lib/distance.ts`, test de `haversine`).
- **Vista cenital**: parámetro `pitch` en la URL (0–85, se restaura y se actualiza) y botón en el panel (en móvil, etiqueta corta "Cenital"/"3D", con `aria-label` completo). Los vuelos conservan la inclinación elegida.
- **Carga inicial**: cascarón estático en `index.html` (pinta enseguida) + capa "Cargando el mapa…" hasta el primer `idle`.
- **Acerca de** (`<dialog>` nativo, ES/EN/AR): cómo se calculan sol y sombras, horas de sol por rayo, límites (alturas OSM, sin árboles/toldos, terreno plano, zona cargada), créditos (OSM/ODbL, OpenFreeMap, Photon, librerías) y la nota de Mapbox GL JS v3.
- **i18n**: test que exige las mismas claves y los mismos `{placeholders}` en es/en/ar (42 tests en total). RTL revisado en móvil y escritorio (controles a la izquierda, panel a la derecha, diálogo bien).
- **Mobile-first**: pestañas y botones ≥ 44 px (comprobado por script: ningún `button/input/select` visible por debajo, salvo casillas), panel plegable, máximo 60 vh. Contraste: azul #0b5cad sobre blanco, avisos en marrón oscuro sobre crema (nada amarillo sobre claro).
- **README** (inglés), **ATTRIBUTIONS.md**, MIT (`LICENSE` ya copiado). `vite preview` ahora respeta la base `/sun-map-explorer/` (antes servía HTML en vez de los assets).
- **Rendimiento de arranque**: MapLibre se carga bajo demanda (bundle principal 1,4 MB → 323 KB; MapLibre 1,1 MB en su propio chunk), precarga del estilo, sin MSAA en pantallas ≥ 1,5 DPR o táctiles, `validateStyle: false`.

**Un error mío en el camino**: al cargar MapLibre de forma diferida, su CSS (`.maplibregl-map { position: relative }`) llegaba después del mío y la capa del mapa quedaba de 300 px de alto (en blanco). Corregido con selector `.map.maplibregl-map`. Las medidas de Lighthouse hechas antes de ese arreglo estaban sobre un mapa de 300 px y las repetí.

**Criterios — cómo los verifiqué**

1. _Vuelos largos (< ~5 s en mi PC)_: salto desde Barcelona a otro continente hasta que la capa de sombras es visible, medido con Chrome headless en el servidor de desarrollo: Dubái 3,2 s, Nueva York 3,0 s, Santiago 2,0 s (antes 7–17 s). `moveend` ocurre al instante; el tiempo es de carga de teselas (`idle` 1,8 s) + cálculo. Ayudó además calcular en cuanto cargan las teselas de edificios (evento `sourcedata`) sin esperar a `idle`. Primera visita a una región en frío puede tardar más (en una medición previa, Dubái 7,8 s antes de esa mejora).
2. _Vista cenital_: botón → `pitch=0` en la URL y el botón pasa a "Vista 3D"; de vuelta → 58; abrir `?pitch=30` restaura 30°.
3. _Indicador de carga_: a los 0,7 s de `domcontentloaded` el cascarón/capa ya está visible y desaparece cuando el mapa está listo.
4. _Móvil 390 × 844, DPR 2, táctil, CPU ×4_ (CDP) y `hardwareConcurrency` = 4: mapa listo en ~6–8 s; cada hora nueva del deslizador (1200 edificios) muestra sus sombras a los **0,7–0,8 s** (cálculo en worker 0,4–0,6 s); tareas largas del hilo principal durante el deslizador de 60–126 ms; consola sin errores. Con 8 núcleos y 2500 edificios (mismo ×4): 0,6–0,7 s en la medición previa al arreglo del CSS. **Decisión sobre el tope**: no hizo falta bajarlo más; mantengo **1200 edificios con ≤ 4 núcleos** (≈ la mitad de trabajo que 2500 para obtener casi lo mismo en pantalla) y 2500 en el resto. Limitación: no sé si el ×4 de CDP frena también al worker; no es un teléfono real.
5. _Lighthouse (Chrome headless, WebGL por software, build de producción)_: **móvil: Performance 54, Accessibility 100, Best Practices 100**; escritorio: Performance 79, Accessibility 100, Best Practices 100; consola sin errores. **El objetivo Performance ≥ 80 en móvil NO se cumple en este entorno.** El TBT (~1,9 s) lo domina la primera compilación de shaders/primer fotograma de MapLibre (`_setupPainter`), que no depende de los píxeles (probé bajar el pixelRatio a 1: sin efecto) ni se puede trocear. Un portátil con GPU real puede dar mejor número; mide con DevTools → Lighthouse → Mobile y dime el resultado.

**Pendiente / para decidir**

- Performance móvil ≥ 80: si importa para el portafolio, las opciones reales son una portada estática (imagen del mapa) que cargue el mapa interactivo al primer toque, o aligerar el estilo (menos capas). Lo dejé en el backlog; no lo implementé sin tu aprobación.
- Capturas del README, enlace a la demo, `gh repo create`, push y GitHub Pages: esperan tu autorización explícita.
- "Desde mi ubicación" sigue sin probarse en un teléfono real.

## Publicación (hecha)

- Repo: https://github.com/sergiohoo/sun-map-explorer (público). Demo: https://sergiohoo.github.io/sun-map-explorer/ (GitHub Pages por Actions, CI y despliegue en verde).
- Antes de publicar: sin secretos ni `.env`, sin rutas locales ni nombres de clientes, `LICENSE` MIT presente, merge `--no-ff` de `feature/sun-map-demo` en `main`.
- GitHub rechazó el primer push por privacidad del correo; reescribí el autor/committer de los commits (aún sin publicar) al correo `noreply` de GitHub y configuré ese correo en este repo.
- Pendiente (tuyo): medir Lighthouse con GPU real; probar "Desde mi ubicación" en un teléfono.
