'use server'

import { refresh } from 'next/cache'
import { redirect } from 'next/navigation'
import { CUISINES } from '@/config/cuisines'
import { ca } from '@/i18n/ca'
import { requireUser } from '@/lib/auth'
import { errorMessage, type ActionState } from '@/lib/errors'
import { createClient } from '@/lib/supabase/server'
import { WISH_NOTE_MAX } from '@/lib/wishlist'

// «Per provar». La sessió de l'usuari fa la feina; la RPC (add_to_wishlist) i
// la RLS (DELETE) decideixen. Aquí només es valida perquè l'error sigui clar.

const CUISINE_CODES = new Set(CUISINES.map((c) => c.code))
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/

/** Afegir des del formulari: un restaurant triat o un de nou, i el perquè. */
export async function addToWishlist(groupId: string, _prev: ActionState, formData: FormData): Promise<ActionState> {
  const text = (key: string) => String(formData.get(key) ?? '').trim()
  const restaurantId = text('restaurant_id')
  const name = text('name')
  const city = text('city')
  const address = text('address')
  const cuisine = text('cuisine')
  const note = text('note')

  if (!UUID.test(groupId)) return { error: ca.errors.not_member }
  if (restaurantId && !UUID.test(restaurantId)) return { error: ca.errors.restaurant_not_found }
  if (!restaurantId) {
    if (!name) return { error: ca.errors.restaurant_name_required }
    if (name.length > 80 || city.length > 60 || address.length > 160) return { error: ca.errors.name_too_long }
    if (!CUISINE_CODES.has(cuisine)) return { error: ca.errors.cuisine_required }
  }
  if (note.length > WISH_NOTE_MAX) return { error: ca.errors.note_too_long }

  const supabase = await createClient()
  const { error } = await supabase.rpc('add_to_wishlist', {
    p_group_id: groupId,
    ...(restaurantId
      ? { p_restaurant_id: restaurantId }
      : { p_restaurant_name: name, p_city: city, p_address: address, p_cuisine_origin: cuisine }),
    ...(note ? { p_note: note } : {}),
  })
  if (error) return { error: errorMessage(error) }
  redirect(`/g/${groupId}/per-provar`)
}

/** «Jo també» (pendent) o «Hi vull tornar» (visitat): la meva fila, nova o renovada. */
export async function wantToGo(groupId: string, restaurantId: string): Promise<ActionState> {
  if (!UUID.test(groupId) || !UUID.test(restaurantId)) return { error: ca.errors.restaurant_not_found }
  const supabase = await createClient()
  const { error } = await supabase.rpc('add_to_wishlist', { p_group_id: groupId, p_restaurant_id: restaurantId })
  if (error) return { error: errorMessage(error) }
  refresh()
  return { error: null, ok: true }
}

/**
 * Treure de la llista. `mine`: la meva fila. `all`: les de tothom (la RLS
 * només ho deixa fer a un admin; si no ho és, no s'esborra res i es diu).
 */
export async function removeFromWishlist(groupId: string, restaurantId: string, scope: 'mine' | 'all'): Promise<ActionState> {
  if (!UUID.test(groupId) || !UUID.test(restaurantId)) return { error: ca.errors.restaurant_not_found }
  if (scope !== 'mine' && scope !== 'all') return { error: ca.errors.cannot_remove_wish }
  const user = await requireUser()
  const supabase = await createClient()
  let query = supabase.from('wishlist').delete().eq('group_id', groupId).eq('restaurant_id', restaurantId)
  if (scope === 'mine') query = query.eq('user_id', user.id)
  const { data, error } = await query.select('user_id')
  if (error) return { error: errorMessage(error) }
  if (!data?.length) return { error: ca.errors.cannot_remove_wish }
  refresh()
  return { error: null, ok: true }
}
