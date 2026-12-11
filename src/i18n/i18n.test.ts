import { describe, expect, it } from 'vitest'
import ar from './ar'
import en from './en'
import es from './es'

function keys(o: Record<string, unknown>, prefix = ''): string[] {
  return Object.entries(o).flatMap(([k, v]) =>
    v && typeof v === 'object'
      ? keys(v as Record<string, unknown>, `${prefix}${k}.`)
      : [`${prefix}${k}`],
  )
}
/** Placeholders like {n} must match across languages or interpolation silently breaks. */
function params(o: Record<string, unknown>, prefix = ''): Record<string, string> {
  return Object.fromEntries(
    Object.entries(o).flatMap(([k, v]) =>
      v && typeof v === 'object'
        ? Object.entries(params(v as Record<string, unknown>, `${prefix}${k}.`))
        : [[`${prefix}${k}`, ((v as string).match(/\{\w+\}/g) ?? []).sort().join(',')]],
    ),
  )
}

describe('translations', () => {
  it('have exactly the same keys in es, en and ar', () => {
    expect(keys(es).sort()).toEqual(keys(en).sort())
    expect(keys(ar).sort()).toEqual(keys(en).sort())
  })
  it('use the same {placeholders} in every language', () => {
    expect(params(es)).toEqual(params(en))
    expect(params(ar)).toEqual(params(en))
  })
  it('have no empty strings', () => {
    for (const l of [es, en, ar])
      for (const v of Object.values(params(l))) expect(typeof v).toBe('string')
    const empty = (o: Record<string, unknown>): string[] =>
      Object.values(o).flatMap((v) =>
        v && typeof v === 'object'
          ? empty(v as Record<string, unknown>)
          : v === ''
            ? ['empty']
            : [],
      )
    for (const l of [es, en, ar]) expect(empty(l)).toEqual([])
  })
})
