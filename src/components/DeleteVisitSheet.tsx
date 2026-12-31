'use client'

import { Trash2 } from 'lucide-react'
import { useState, useTransition, type TransitionStartFunction } from 'react'
import { deleteVisit } from '@/app/actions/visits'
import { BottomSheet, useCloseSheet } from '@/components/BottomSheet'
import { Flag } from '@/components/Flag'
import { Button } from '@/components/ui/Button'
import { ErrorText } from '@/components/ui/Card'
import { ca } from '@/i18n/ca'
import { formatDayShort, formatScore } from '@/lib/format'

export type DeletableVisit = {
  visitId: string
  name: string
  cuisineOrigin: string
  visitDate: string
  city: string | null
  score: number
}

/** Full inferior per confirmar que s'esborra una visita (des del rànquing). */
export function DeleteVisitSheet({ visit, onClose }: { visit: DeletableVisit; onClose: () => void }) {
  const [pending, startTransition] = useTransition()
  return (
    <BottomSheet labelledBy="delete-visit-title" locked={pending} onClose={onClose}>
      <DeleteVisitBody visit={visit} pending={pending} startTransition={startTransition} />
    </BottomSheet>
  )
}

function DeleteVisitBody({
  visit,
  pending,
  startTransition,
}: {
  visit: DeletableVisit
  pending: boolean
  startTransition: TransitionStartFunction
}) {
  const close = useCloseSheet()
  const [error, setError] = useState<string | null>(null)

  return (
    <>
      <div className="flex items-center gap-3 rounded-xl bg-surface-2 px-3 py-2.5">
        <Flag code={visit.cuisineOrigin} />
        <div className="min-w-0 flex-1">
          <p className="truncate font-medium text-heading">{visit.name}</p>
          <p className="truncate text-sm text-subtle">
            <time dateTime={visit.visitDate} className="tabular">
              {formatDayShort(visit.visitDate)}
            </time>
            {visit.city && ` · ${visit.city}`}
          </p>
        </div>
        <span className="tabular shrink-0 font-display text-2xl font-semibold text-heading">{formatScore(visit.score)}</span>
      </div>

      <h2 id="delete-visit-title" className="mt-4 font-display text-xl font-semibold text-heading">
        {ca.ranking.deleteTitle}
      </h2>
      <p className="mt-1 text-label">{ca.ranking.deleteText}</p>

      <div className="mt-4 flex flex-col gap-2">
        <ErrorText>{error}</ErrorText>
        <Button
          type="button"
          variant="danger"
          disabled={pending}
          onClick={() => {
            setError(null)
            startTransition(async () => {
              const result = await deleteVisit(visit.visitId)
              if (result.error) setError(result.error)
              else close()
            })
          }}
        >
          <Trash2 size={20} aria-hidden />
          {pending ? ca.ranking.deleting : ca.ranking.deleteConfirm}
        </Button>
        <Button type="button" variant="secondary" onClick={close} disabled={pending}>
          {ca.common.cancel}
        </Button>
      </div>
    </>
  )
}
