import type { LatLon } from './coords'
import type { Lang } from './urlState'

export interface GeoResult extends LatLon {
  id: string
  name: string
  detail: string
}

interface PhotonFeature {
  geometry: { coordinates: [number, number] }
  properties: Record<string, string | number | undefined>
}

/** Pure mapping so it can be unit-tested without network. */
export function mapPhoton(features: PhotonFeature[]): GeoResult[] {
  return features.map((f, i) => {
    const p = f.properties
    const street = [p.street, p.housenumber].filter(Boolean).join(' ')
    const name = String(p.name ?? (street || p.city || p.country || '?'))
    const detail = [street && street !== name ? street : '', p.district, p.city, p.state, p.country]
      .filter((x, idx, arr) => x && arr.indexOf(x) === idx && x !== name)
      .join(', ')
    const [lon, lat] = f.geometry.coordinates
    return { id: `${p.osm_type}${p.osm_id}-${i}`, name, detail, lat, lon }
  })
}

// Photon only supports these response languages; others fall back to its default.
const PHOTON_LANGS: Lang[] = ['es', 'en']

/** Fair-use: callers must debounce (400 ms) and cancel stale requests via `signal`. */
export async function searchPlaces(
  query: string,
  lang: Lang,
  signal?: AbortSignal,
): Promise<GeoResult[]> {
  const u = new URL('https://photon.komoot.io/api/')
  u.searchParams.set('q', query)
  u.searchParams.set('limit', '6')
  if (PHOTON_LANGS.includes(lang)) u.searchParams.set('lang', lang)
  const res = await fetch(u, { signal })
  if (!res.ok) throw new Error(`Photon ${res.status}`)
  const json = (await res.json()) as { features: PhotonFeature[] }
  return mapPhoton(json.features)
}
