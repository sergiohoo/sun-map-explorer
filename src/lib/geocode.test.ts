import { describe, expect, it } from 'vitest'
import { buildPhotonUrl } from './geocode'

describe('buildPhotonUrl', () => {
  it('omits lang for es and ar (unsupported by Photon)', () => {
    for (const l of ['es', 'ar']) {
      const u = buildPhotonUrl('Plaza de Armas, Santiago', l)
      expect(u.searchParams.has('lang')).toBe(false)
      expect(u.searchParams.get('q')).toBe('Plaza de Armas, Santiago')
    }
  })
  it('sends lang for en', () => {
    expect(buildPhotonUrl('x', 'en').searchParams.get('lang')).toBe('en')
  })
})
