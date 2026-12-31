'use client'

import { DoorOpen } from 'lucide-react'
import { useActionState } from 'react'
import { Field, inputClass, RestaurantFields } from '@/components/RestaurantFields'
import { Button } from '@/components/ui/Button'
import { ErrorText } from '@/components/ui/Card'
import { ca } from '@/i18n/ca'
import { initialActionState, type ActionState } from '@/lib/errors'
import type { Restaurant } from '@/lib/visits'

export function NewRoomForm({
  action: serverAction,
  restaurants,
  wishlist,
  initial,
  defaultDate,
  maxDate,
}: {
  action: (prev: ActionState, formData: FormData) => Promise<ActionState>
  restaurants: Restaurant[]
  /** Els pendents de «Per provar», a un toc. */
  wishlist: Restaurant[]
  /** Ja triat (des de «Hi anem» a la llista). */
  initial: Restaurant | null
  defaultDate: string
  maxDate: string
}) {
  const [state, action, pending] = useActionState(serverAction, initialActionState)

  return (
    <form action={action} className="flex flex-col gap-5">
      <RestaurantFields restaurants={restaurants} quickPicks={wishlist} initial={initial} />

      <div className="grid grid-cols-2 items-end gap-3">
        <Field label={ca.newRoom.dateLabel}>
          <input
            type="date"
            name="visit_date"
            required
            defaultValue={defaultDate}
            max={maxDate}
            className={`${inputClass} text-base`}
          />
        </Field>
        <Field label={ca.newRoom.priceLabel} optional>
          <div className="relative">
            <input
              name="price"
              inputMode="decimal"
              autoComplete="off"
              placeholder={ca.newRoom.pricePlaceholder}
              className={`${inputClass} pr-8`}
            />
            <span aria-hidden className="pointer-events-none absolute inset-y-0 right-3 flex items-center text-subtle">
              €
            </span>
          </div>
        </Field>
      </div>

      <ErrorText>{state.error}</ErrorText>
      <Button type="submit" size="lg" disabled={pending}>
        <DoorOpen size={22} aria-hidden />
        {pending ? ca.newRoom.creating : ca.newRoom.create}
      </Button>
    </form>
  )
}
