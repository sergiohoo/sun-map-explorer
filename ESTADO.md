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

## Siguiente: Fase 4 (idiomas, pulido, publicación)
