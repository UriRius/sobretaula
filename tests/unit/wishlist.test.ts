import { describe, expect, it } from 'vitest'
import { formatNames } from '@/lib/format'
import { buildWishlist, mapsUrl, type WishRow, type WishVisit } from '@/lib/wishlist'

const row = (restaurantId: string, userId: string, createdAt: string, note: string | null = null): WishRow => ({
  restaurantId,
  userId,
  note,
  createdAt,
})

const visit = (id: string, restaurantId: string, createdAt: string, status: WishVisit['status'] = 'closed'): WishVisit => ({
  id,
  restaurantId,
  status,
  createdAt,
  visitDate: createdAt.slice(0, 10),
  roomCode: `C${id.toUpperCase()}`,
})

describe('per provar: pendent o visitat (es calcula, no es guarda)', () => {
  it('sense cap visita, és pendent, amb qui el va proposar primer', () => {
    const { pending, visited } = buildWishlist(
      [row('r1', 'mario', '2026-11-12T10:00:00Z'), row('r1', 'piti', '2026-11-10T19:00:00Z', 'Els dumplings')],
      [],
    )
    expect(visited).toEqual([])
    expect(pending).toHaveLength(1)
    expect(pending[0].recommendations.map((r) => r.userId)).toEqual(['piti', 'mario'])
    expect(pending[0].recommendations[0].note).toBe('Els dumplings')
    expect(pending[0].openRoom).toBeNull()
  })

  it('una visita tancada posterior el marca com a visitat', () => {
    const { pending, visited } = buildWishlist(
      [row('r1', 'mario', '2026-10-20T20:00:00Z')],
      [visit('v1', 'r1', '2026-11-07T21:00:00Z')],
    )
    expect(pending).toEqual([])
    expect(visited).toEqual([
      {
        kind: 'visited',
        restaurantId: 'r1',
        recommendations: [{ userId: 'mario', note: null, createdAt: '2026-10-20T20:00:00Z' }],
        visit: { id: 'v1', visitDate: '2026-11-07' },
      },
    ])
  })

  it('una visita d\'abans d\'apuntar-lo no compta («tornem-hi»)', () => {
    const { pending, visited } = buildWishlist([row('r1', 'oriol', '2026-12-01T10:00:00Z')], [visit('v1', 'r1', '2026-06-06T21:00:00Z')])
    expect(visited).toEqual([])
    expect(pending.map((p) => p.restaurantId)).toEqual(['r1'])
  })

  it('una visita d\'un altre restaurant no compta', () => {
    const { pending } = buildWishlist([row('r1', 'oriol', '2026-10-01T10:00:00Z')], [visit('v1', 'r2', '2026-11-01T21:00:00Z')])
    expect(pending).toHaveLength(1)
  })

  it('una sala oberta posterior: ara hi sou (encara pendent fins que es tanqui)', () => {
    const { pending, visited } = buildWishlist(
      [row('r1', 'oriol', '2026-12-01T10:00:00Z')],
      [visit('v1', 'r1', '2026-12-30T21:00:00Z', 'voting')],
    )
    expect(visited).toEqual([])
    expect(pending[0].openRoom).toEqual({ visitId: 'v1', roomCode: 'CV1' })
  })

  it('«hi vull tornar» després de visitar-lo: pendent amb només qui hi vol tornar', () => {
    const { pending, visited } = buildWishlist(
      [row('r1', 'piti', '2026-01-01T10:00:00Z'), row('r1', 'joel', '2026-03-01T10:00:00Z')],
      [visit('v1', 'r1', '2026-02-01T21:00:00Z')],
    )
    expect(visited).toEqual([])
    expect(pending[0].recommendations.map((r) => r.userId)).toEqual(['joel'])
  })

  it('visitat dues vegades després: surt la visita més recent', () => {
    const { visited } = buildWishlist(
      [row('r1', 'piti', '2026-01-01T10:00:00Z'), row('r1', 'joel', '2026-03-01T10:00:00Z')],
      [visit('v1', 'r1', '2026-02-01T21:00:00Z'), visit('v2', 'r1', '2026-04-01T21:00:00Z')],
    )
    expect(visited[0].visit.id).toBe('v2')
    expect(visited[0].recommendations.map((r) => r.userId)).toEqual(['piti', 'joel'])
  })

  it('ordre: sala oberta primer, després on vol anar més gent, després el més nou', () => {
    const { pending } = buildWishlist(
      [
        row('un-vell', 'a', '2026-11-01T10:00:00Z'),
        row('un-nou', 'a', '2026-12-20T10:00:00Z'),
        row('tres', 'a', '2026-10-01T10:00:00Z'),
        row('tres', 'b', '2026-10-02T10:00:00Z'),
        row('tres', 'c', '2026-10-03T10:00:00Z'),
        row('sala', 'a', '2026-09-01T10:00:00Z'),
      ],
      [visit('v', 'sala', '2026-12-30T21:00:00Z', 'revealing')],
    )
    expect(pending.map((p) => p.restaurantId)).toEqual(['sala', 'tres', 'un-nou', 'un-vell'])
  })

  it('visitats: el de la visita més recent primer', () => {
    const { visited } = buildWishlist(
      [row('r1', 'a', '2026-01-01T10:00:00Z'), row('r2', 'a', '2026-01-01T10:00:00Z')],
      [visit('v1', 'r1', '2026-03-01T21:00:00Z'), visit('v2', 'r2', '2026-05-01T21:00:00Z')],
    )
    expect(visited.map((v) => v.restaurantId)).toEqual(['r2', 'r1'])
  })
})

describe('per provar: textos i enllaços', () => {
  it('l\'enllaç al mapa cerca el nom, l\'adreça i la població', () => {
    expect(mapsUrl({ name: 'Dim Sum Garden', address: 'Carrer de la Diputació, 101', city: 'Barcelona' })).toBe(
      'https://www.google.com/maps/search/?api=1&query=Dim%20Sum%20Garden%2C%20Carrer%20de%20la%20Diputaci%C3%B3%2C%20101%2C%20Barcelona',
    )
    expect(mapsUrl({ name: 'Can Pep', address: null, city: null })).toBe('https://www.google.com/maps/search/?api=1&query=Can%20Pep')
  })

  it('noms en català: «Piti, Mario i Joel»', () => {
    expect(formatNames(['Piti'])).toBe('Piti')
    expect(formatNames(['Piti', 'Mario'])).toBe('Piti i Mario')
    expect(formatNames(['Piti', 'Mario', 'Joel'])).toBe('Piti, Mario i Joel')
  })
})
