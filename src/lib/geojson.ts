import bbox from '@turf/bbox'

export const MAX_GEOJSON_BYTES = 15 * 1024 * 1024

export type GeoKind = 'point' | 'line' | 'polygon'

export interface ParsedGeoJson {
  data: GeoJSON.FeatureCollection
  kinds: GeoKind[]
  count: number
  bounds: [number, number, number, number]
}

const KIND: Record<string, GeoKind> = {
  Point: 'point',
  MultiPoint: 'point',
  LineString: 'line',
  MultiLineString: 'line',
  Polygon: 'polygon',
  MultiPolygon: 'polygon',
}

export class GeoJsonError extends Error {
  constructor(readonly code: 'too-big' | 'invalid-json' | 'not-geojson' | 'empty') {
    super(code)
  }
}

function collect(g: GeoJSON.Geometry | null, out: GeoJSON.Geometry[]) {
  if (!g) return
  if (g.type === 'GeometryCollection') g.geometries.forEach((x) => collect(x, out))
  else if (g.type in KIND) out.push(g)
}

/** Accepts a FeatureCollection, a Feature or a bare geometry. Everything stays in the browser. */
export function parseGeoJson(text: string): ParsedGeoJson {
  if (text.length > MAX_GEOJSON_BYTES) throw new GeoJsonError('too-big')
  let raw: unknown
  try {
    raw = JSON.parse(text)
  } catch {
    throw new GeoJsonError('invalid-json')
  }
  const obj = raw as { type?: string; features?: unknown[] }
  let feats: GeoJSON.Feature[]
  if (obj?.type === 'FeatureCollection' && Array.isArray(obj.features))
    feats = obj.features as GeoJSON.Feature[]
  else if (obj?.type === 'Feature') feats = [obj as unknown as GeoJSON.Feature]
  else if (typeof obj?.type === 'string' && (obj.type in KIND || obj.type === 'GeometryCollection'))
    feats = [{ type: 'Feature', properties: {}, geometry: obj as unknown as GeoJSON.Geometry }]
  else throw new GeoJsonError('not-geojson')

  const out: GeoJSON.Feature[] = []
  const kinds = new Set<GeoKind>()
  for (const f of feats) {
    const geoms: GeoJSON.Geometry[] = []
    collect(f?.geometry ?? null, geoms)
    for (const g of geoms) {
      kinds.add(KIND[g.type]!)
      out.push({ type: 'Feature', properties: f.properties ?? {}, geometry: g })
    }
  }
  if (out.length === 0) throw new GeoJsonError('empty')
  const data: GeoJSON.FeatureCollection = { type: 'FeatureCollection', features: out }
  const b = bbox(data)
  if (b.some((v) => !Number.isFinite(v))) throw new GeoJsonError('not-geojson')
  return { data, kinds: [...kinds], count: out.length, bounds: [b[0]!, b[1]!, b[2]!, b[3]!] }
}
