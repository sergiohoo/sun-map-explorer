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

// Photon only accepts these response languages (anything else returns HTTP 400).
// For es/ar we omit `lang`: the default returns local names, which is what we want.
const PHOTON_LANGS: readonly string[] = ['en', 'de', 'fr']

export function buildPhotonUrl(query: string, lang: Lang | string): URL {
  const u = new URL('https://photon.komoot.io/api/')
  u.searchParams.set('q', query)
  u.searchParams.set('limit', '6')
  if (PHOTON_LANGS.includes(lang)) u.searchParams.set('lang', lang)
  return u
}

/** `http` = server answered with an error status; `network` = request never completed. */
export class GeocodeError extends Error {
  constructor(
    readonly kind: 'http' | 'network',
    readonly status?: number,
  ) {
    super(kind === 'http' ? `Photon HTTP ${status}` : 'Network error')
  }
}

/** Fair-use: callers must debounce (400 ms) and cancel stale requests via `signal`. */
export async function searchPlaces(
  query: string,
  lang: Lang,
  signal?: AbortSignal,
): Promise<GeoResult[]> {
  let res: Response
  try {
    res = await fetch(buildPhotonUrl(query, lang), { signal })
  } catch (e) {
    if ((e as Error).name === 'AbortError') throw e
    throw new GeocodeError('network')
  }
  if (!res.ok) throw new GeocodeError('http', res.status)
  const json = (await res.json()) as { features: PhotonFeature[] }
  return mapPhoton(json.features)
}
