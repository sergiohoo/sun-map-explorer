import { isValidLatLon } from './coords'

export type Lang = 'es' | 'en' | 'ar'
export const LANGS: Lang[] = ['es', 'en', 'ar']

export interface ShareState {
  lat: number
  lon: number
  zoom: number
  pitch: number
  date: string
  time: string
  lang: Lang
}

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/
const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/

export function isLang(v: unknown): v is Lang {
  return typeof v === 'string' && (LANGS as string[]).includes(v)
}

/** Reads whatever valid fields exist in the query string; invalid ones are ignored. */
export function parseShareState(search: string): Partial<ShareState> {
  const p = new URLSearchParams(search)
  const out: Partial<ShareState> = {}
  const lat = p.get('lat')
  const lon = p.get('lon')
  if (lat !== null && lon !== null && isValidLatLon(Number(lat), Number(lon))) {
    out.lat = Number(lat)
    out.lon = Number(lon)
  }
  const z = Number(p.get('z'))
  if (p.get('z') !== null && Number.isFinite(z) && z >= 0 && z <= 22) out.zoom = z
  const pitch = Number(p.get('pitch'))
  if (p.get('pitch') !== null && Number.isFinite(pitch) && pitch >= 0 && pitch <= 85)
    out.pitch = pitch
  const date = p.get('date')
  if (date && DATE_RE.test(date) && !Number.isNaN(Date.parse(date))) out.date = date
  const time = p.get('time')
  if (time && TIME_RE.test(time)) out.time = time
  const lang = p.get('lang')
  if (isLang(lang)) out.lang = lang
  return out
}

export function serializeShareState(s: ShareState): string {
  const p = new URLSearchParams()
  p.set('lat', s.lat.toFixed(5))
  p.set('lon', s.lon.toFixed(5))
  p.set('z', s.zoom.toFixed(2))
  p.set('pitch', String(Math.round(s.pitch)))
  p.set('date', s.date)
  p.set('time', s.time)
  p.set('lang', s.lang)
  return p.toString()
}
