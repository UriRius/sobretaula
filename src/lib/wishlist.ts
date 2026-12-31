// «Per provar»: l'estat de cada restaurant de la llista d'un grup. Lògica
// pura (sense BD), amb tests a tests/unit/wishlist.test.ts.
//
// «Visitat» no es guarda mai (migració 6): una fila (una persona que hi vol
// anar) està complerta quan el grup té una visita TANCADA al restaurant
// creada després de la fila. Si s'esborra la visita, torna a estar pendent;
// «Hi vull tornar» renova la fila (created_at = ara) i torna a estar pendent.

/** Mida màxima del «per què» (la BD té el mateix límit: wishlist_note_len). */
export const WISH_NOTE_MAX = 140

export type WishRow = { restaurantId: string; userId: string; note: string | null; createdAt: string }

export type WishVisit = {
  id: string
  restaurantId: string
  status: 'voting' | 'revealing' | 'closed'
  createdAt: string
  visitDate: string
  roomCode: string
}

export type Recommendation = { userId: string; note: string | null; createdAt: string }

export type PendingWish = {
  kind: 'pending'
  restaurantId: string
  /** Qui hi vol anar, de qui el va proposar primer a l'últim «jo també». */
  recommendations: Recommendation[]
  /** Una sala oberta (votant o revelant) posterior: ara mateix hi sou. */
  openRoom: { visitId: string; roomCode: string } | null
}

export type VisitedWish = {
  kind: 'visited'
  restaurantId: string
  recommendations: Recommendation[]
  /** La visita més recent que la va complir. */
  visit: { id: string; visitDate: string }
}

const time = (iso: string) => Date.parse(iso)
const byCreated = (a: { createdAt: string }, b: { createdAt: string }) => time(a.createdAt) - time(b.createdAt)

export function buildWishlist(rows: readonly WishRow[], visits: readonly WishVisit[]): { pending: PendingWish[]; visited: VisitedWish[] } {
  const rowsByRestaurant = groupBy(rows, (r) => r.restaurantId)
  const visitsByRestaurant = groupBy(visits, (v) => v.restaurantId)
  const pending: PendingWish[] = []
  const visited: VisitedWish[] = []

  for (const [restaurantId, wishRows] of rowsByRestaurant) {
    const restaurantVisits = [...(visitsByRestaurant.get(restaurantId) ?? [])].sort(byCreated)
    const closed = restaurantVisits.filter((v) => v.status === 'closed')
    const recommendations = [...wishRows].sort(byCreated).map(({ userId, note, createdAt }) => ({ userId, note, createdAt }))

    const fulfilledBy = (row: Recommendation) => closed.find((v) => time(v.createdAt) > time(row.createdAt))
    const open = recommendations.filter((row) => !fulfilledBy(row))

    if (open.length > 0) {
      const since = time(open[0].createdAt)
      const room = restaurantVisits.find((v) => v.status !== 'closed' && time(v.createdAt) > since)
      pending.push({
        kind: 'pending',
        restaurantId,
        recommendations: open,
        openRoom: room ? { visitId: room.id, roomCode: room.roomCode } : null,
      })
    } else {
      const latest = recommendations
        .map(fulfilledBy)
        .filter((v): v is WishVisit => v !== undefined)
        .sort(byCreated)
        .at(-1)!
      visited.push({ kind: 'visited', restaurantId, recommendations, visit: { id: latest.id, visitDate: latest.visitDate } })
    }
  }

  // Primer, on sou ara; després, on vol anar més gent; dins d'un empat, el
  // més nou (l'última recomanació no queda enterrada).
  pending.sort(
    (a, b) =>
      Number(b.openRoom !== null) - Number(a.openRoom !== null) ||
      b.recommendations.length - a.recommendations.length ||
      latestTime(b.recommendations) - latestTime(a.recommendations),
  )
  visited.sort((a, b) => b.visit.visitDate.localeCompare(a.visit.visitDate))
  return { pending, visited }
}

function latestTime(recommendations: readonly Recommendation[]): number {
  return Math.max(...recommendations.map((r) => time(r.createdAt)))
}

function groupBy<T>(items: readonly T[], key: (item: T) => string): Map<string, T[]> {
  const map = new Map<string, T[]>()
  for (const item of items) {
    const list = map.get(key(item))
    if (list) list.push(item)
    else map.set(key(item), [item])
  }
  return map
}

/** Google Maps cercant el nom i l'adreça (sense clau d'API: és un enllaç). */
export function mapsUrl(restaurant: { name: string; address: string | null; city: string | null }): string {
  const query = [restaurant.name, restaurant.address, restaurant.city].filter(Boolean).join(', ')
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(query)}`
}
