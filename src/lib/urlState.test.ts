import { describe, expect, it } from 'vitest'
import { parseShareState, serializeShareState } from './urlState'

describe('share state', () => {
  it('round-trips', () => {
    const s = {
      lat: 40.758,
      lon: -73.985,
      zoom: 16,
      date: '2026-06-21',
      time: '09:30',
      lang: 'ar' as const,
    }
    expect(parseShareState(serializeShareState(s))).toEqual(s)
  })
  it('ignores invalid fields but keeps valid ones', () => {
    const r = parseShareState('?lat=99&lon=0&z=abc&date=2026-13-40&time=25:00&lang=xx')
    expect(r).toEqual({})
    expect(parseShareState('?lat=1&lon=2&lang=en')).toEqual({ lat: 1, lon: 2, lang: 'en' })
  })
})
