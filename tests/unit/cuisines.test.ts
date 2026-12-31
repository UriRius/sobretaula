import { existsSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { CUISINES, cuisineName, flagFor } from '@/config/cuisines'

describe('bandera de cada origen', () => {
  it('cuina catalana → senyera', () => {
    expect(flagFor('es-ct')).toEqual({ kind: 'senyera' })
  })

  it('espanyola → bandera espanyola', () => {
    expect(flagFor('es')).toEqual({ kind: 'country', country: 'es' })
  })

  it('resta del món → la del país', () => {
    expect(flagFor('it')).toEqual({ kind: 'country', country: 'it' })
    expect(flagFor('jp')).toEqual({ kind: 'country', country: 'jp' })
  })

  it('sense país clar (o un codi que no és a la llista) → globus', () => {
    expect(flagFor('fusio')).toEqual({ kind: 'globe' })
    expect(flagFor('intl')).toEqual({ kind: 'globe' })
    expect(flagFor('es-pv')).toEqual({ kind: 'globe' })
  })
})

describe('llista de cuines', () => {
  it('els codis són únics i compleixen el CHECK de la BD', () => {
    const codes = CUISINES.map((c) => c.code)
    expect(new Set(codes).size).toBe(codes.length)
    for (const code of codes) expect(code).toMatch(/^([a-z]{2}(-[a-z]{2,3})?|fusio|intl)$/)
  })

  it('cap comunitat autònoma: l\'única regió és Catalunya', () => {
    expect(CUISINES.filter((c) => c.code.includes('-')).map((c) => c.code)).toEqual(['es-ct'])
  })

  it('cada país té el seu SVG a flag-icons', () => {
    for (const { code } of CUISINES) {
      const flag = flagFor(code)
      if (flag.kind !== 'country') continue
      const svg = new URL(`../../node_modules/flag-icons/flags/4x3/${flag.country}.svg`, import.meta.url)
      expect(existsSync(svg), `${code} → ${flag.country}.svg`).toBe(true)
    }
  })

  it('els noms són en català', () => {
    expect(cuisineName('es-ct')).toBe('Catalana')
    expect(cuisineName('es')).toBe('Espanyola')
    expect(cuisineName('fusio')).toBe('Fusió')
  })
})
