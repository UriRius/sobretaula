'use client'

import { BookmarkPlus } from 'lucide-react'
import { useActionState } from 'react'
import { Field, RestaurantFields } from '@/components/RestaurantFields'
import { Button } from '@/components/ui/Button'
import { ErrorText } from '@/components/ui/Card'
import { ca } from '@/i18n/ca'
import { initialActionState, type ActionState } from '@/lib/errors'
import type { Restaurant } from '@/lib/visits'
import { WISH_NOTE_MAX } from '@/lib/wishlist'

export function WishForm({
  action: serverAction,
  restaurants,
}: {
  action: (prev: ActionState, formData: FormData) => Promise<ActionState>
  restaurants: Restaurant[]
}) {
  const [state, action, pending] = useActionState(serverAction, initialActionState)

  return (
    <form action={action} className="flex flex-col gap-5">
      <RestaurantFields restaurants={restaurants} />

      <Field label={ca.wishlist.noteLabel} optional>
        <textarea
          name="note"
          rows={2}
          maxLength={WISH_NOTE_MAX}
          placeholder={ca.wishlist.notePlaceholder}
          className="min-h-12 w-full resize-none rounded-xl border border-line bg-surface px-3 py-2.5 text-lg text-heading placeholder:text-muted focus:border-primary focus:outline-none"
        />
      </Field>

      <ErrorText>{state.error}</ErrorText>
      <Button type="submit" size="lg" disabled={pending}>
        <BookmarkPlus size={22} aria-hidden />
        {pending ? ca.wishlist.creating : ca.wishlist.create}
      </Button>
    </form>
  )
}
