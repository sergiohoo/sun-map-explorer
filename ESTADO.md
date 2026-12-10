# Estado

## Fase 1: base, ubicación y 3D — código completo, pendiente de prueba de humo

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

## Siguiente: Fase 2 (sol y sombras)
