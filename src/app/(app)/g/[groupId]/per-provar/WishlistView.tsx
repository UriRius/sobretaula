'use client'

import { DoorOpen, MapPin, RotateCcw, ThumbsUp, Trash2, UserRoundMinus, Utensils, type LucideIcon } from 'lucide-react'
import Link from 'next/link'
import { useState, useTransition, type TransitionStartFunction } from 'react'
import { removeFromWishlist, wantToGo } from '@/app/actions/wishlist'
import { Avatar } from '@/components/Avatar'
import { BottomSheet, useCloseSheet } from '@/components/BottomSheet'
import { Flag } from '@/components/Flag'
import { useLongPress } from '@/components/useLongPress'
import { Button, ButtonLink } from '@/components/ui/Button'
import { Card, ErrorText, SectionTitle } from '@/components/ui/Card'
import { ca } from '@/i18n/ca'
import type { ActionState } from '@/lib/errors'
import { formatDayShort, formatNames, formatScore } from '@/lib/format'
import type { RoomPerson, WishlistView as WishlistData } from '@/lib/visits'
import { mapsUrl } from '@/lib/wishlist'

type Pending = WishlistData['pending'][number]
type Visited = WishlistData['visited'][number]
type Item = Pending | Visited
type People = Map<string, RoomPerson>

type SheetAction = { key: 'again' | 'withdraw' | 'remove'; scope: 'mine' | 'all' | null }

/**
 * Què es pot fer amb un restaurant de la llista (mantenint-lo premut). La BD
 * ho torna a comprovar: la RLS només deixa esborrar la teva fila, o totes si
 * ets admin.
 */
function sheetActions(item: Item, me: string, isAdmin: boolean): SheetAction[] {
  const mine = item.recommendations.some((r) => r.userId === me)
  const others = item.recommendations.some((r) => r.userId !== me)
  const actions: SheetAction[] = []
  if (item.kind === 'visited') actions.push({ key: 'again', scope: null })
  if (mine && others) actions.push({ key: 'withdraw', scope: 'mine' })
  if (isAdmin) actions.push({ key: 'remove', scope: 'all' })
  else if (mine && !others) actions.push({ key: 'remove', scope: 'mine' })
  return actions
}

export function WishlistView({
  groupId,
  me,
  isAdmin,
  pending,
  visited,
  people: peopleList,
}: {
  groupId: string
  me: string
  isAdmin: boolean
  pending: Pending[]
  visited: Visited[]
  people: RoomPerson[]
}) {
  const [options, setOptions] = useState<Item | null>(null)
  const people: People = new Map(peopleList.map((p) => [p.id, p]))
  const nameOf = (userId: string) => (userId === me ? ca.common.you : people.get(userId)?.name)
  const recommendedBy = (item: Item) =>
    ca.wishlist.recommendedBy(formatNames(item.recommendations.flatMap((r) => nameOf(r.userId) ?? [])))
  const longPressFor = (item: Item) => (sheetActions(item, me, isAdmin).length ? () => setOptions(item) : undefined)
  const someActions = [...pending, ...visited].some((item) => sheetActions(item, me, isAdmin).length > 0)

  return (
    <>
      {pending.length > 0 && (
        <ul className="flex flex-col gap-3">
          {pending.map((item) => (
            <li key={item.restaurantId}>
              <PendingCard
                item={item}
                groupId={groupId}
                me={me}
                people={people}
                nameOf={nameOf}
                recommendedBy={recommendedBy(item)}
                onLongPress={longPressFor(item)}
              />
            </li>
          ))}
        </ul>
      )}

      {visited.length > 0 && (
        <Card flush>
          <div className="px-4 pt-4">
            <SectionTitle>{ca.wishlist.visitedTitle}</SectionTitle>
          </div>
          <ul className="divide-y divide-line-subtle">
            {visited.map((item) => (
              <li key={item.restaurantId}>
                <VisitedRow item={item} groupId={groupId} recommendedBy={recommendedBy(item)} onLongPress={longPressFor(item)} />
              </li>
            ))}
          </ul>
        </Card>
      )}

      {someActions && <p className="text-center text-xs text-subtle">{ca.wishlist.longPressHint}</p>}

      {options && (
        <WishSheet
          item={options}
          groupId={groupId}
          actions={sheetActions(options, me, isAdmin)}
          othersToo={options.recommendations.some((r) => r.userId !== me)}
          onClose={() => setOptions(null)}
        />
      )}
    </>
  )
}

function PendingCard({
  item,
  groupId,
  me,
  people,
  nameOf,
  recommendedBy,
  onLongPress,
}: {
  item: Pending
  groupId: string
  me: string
  people: People
  nameOf: (userId: string) => string | undefined
  recommendedBy: string
  onLongPress?: () => void
}) {
  const press = useLongPress(onLongPress)
  const [working, startTransition] = useTransition()
  const [error, setError] = useState<string | null>(null)
  const r = item.restaurant
  const mine = item.recommendations.some((rec) => rec.userId === me)
  const where = [r.address, r.city].filter(Boolean).join(' · ')

  function meToo() {
    setError(null)
    startTransition(async () => {
      const result = await wantToGo(groupId, r.id)
      if (result.error) setError(result.error)
    })
  }

  return (
    <article className="rounded-card border border-line-subtle bg-surface p-4 shadow-card">
      <div {...press} className={onLongPress ? 'select-none [-webkit-touch-callout:none]' : ''}>
        {item.openRoom && (
          <p className="mb-2 inline-flex items-center gap-1.5 rounded-full bg-primary-soft px-2.5 py-1 text-xs font-semibold uppercase tracking-wide text-primary-soft-fg">
            <DoorOpen size={14} aria-hidden />
            {ca.wishlist.openRoom}
          </p>
        )}
        <div className="flex items-center gap-3">
          <Flag code={r.cuisineOrigin} size="lg" />
          <div className="min-w-0 flex-1">
            <h2 className="font-display text-xl font-semibold leading-tight text-heading">{r.name}</h2>
            {where && <p className="mt-0.5 text-sm text-subtle">{where}</p>}
          </div>
          {/* Després de mantenir premut, el clic no l'obre (useLongPress el cancel·la). */}
          <a
            href={mapsUrl(r)}
            target="_blank"
            rel="noopener noreferrer"
            aria-label={ca.wishlist.map(r.name)}
            className="-mr-1.5 flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-link hover:bg-surface-2 active:bg-surface-3"
          >
            <MapPin size={22} aria-hidden />
          </a>
        </div>

        {item.recommendations
          .filter((rec) => rec.note)
          .map((rec) => (
            <blockquote key={rec.userId} className="mt-3 rounded-xl bg-surface-2 px-3 py-2 text-label">
              <p>«{rec.note}»</p>
              <footer className="mt-0.5 text-sm text-subtle">— {nameOf(rec.userId)}</footer>
            </blockquote>
          ))}

        <div className="mt-3 flex items-center gap-2">
          <AvatarStack ids={item.recommendations.map((rec) => rec.userId)} people={people} />
          <p className="min-w-0 text-sm text-subtle">{recommendedBy}</p>
        </div>
      </div>

      {error && (
        <div className="mt-3">
          <ErrorText>{error}</ErrorText>
        </div>
      )}

      <div className="mt-4 flex gap-2">
        {!mine && !item.openRoom && (
          <Button type="button" variant="secondary" className="flex-1 px-3" disabled={working} onClick={meToo}>
            <ThumbsUp size={20} aria-hidden />
            {working ? ca.wishlist.meTooPending : ca.wishlist.meToo}
          </Button>
        )}
        {item.openRoom ? (
          <ButtonLink href={`/s/${item.openRoom.roomCode}`} className="flex-1 px-3">
            <DoorOpen size={20} aria-hidden />
            {ca.wishlist.enterRoom}
          </ButtonLink>
        ) : (
          <ButtonLink href={`/g/${groupId}/sala/nova?restaurant=${r.id}`} variant="secondary" className="flex-1 px-3">
            <Utensils size={20} aria-hidden />
            {ca.wishlist.goThere}
          </ButtonLink>
        )}
      </div>
    </article>
  )
}

function VisitedRow({
  item,
  groupId,
  recommendedBy,
  onLongPress,
}: {
  item: Visited
  groupId: string
  recommendedBy: string
  onLongPress?: () => void
}) {
  const press = useLongPress(onLongPress)
  return (
    <Link
      href={`/g/${groupId}/visites/${item.visit.id}`}
      {...press}
      className={`flex min-h-16 items-center gap-3 px-4 py-2.5 hover:bg-surface-2 active:bg-surface-3 ${
        onLongPress ? 'select-none [-webkit-touch-callout:none]' : ''
      }`}
    >
      <Flag code={item.restaurant.cuisineOrigin} />
      <div className="min-w-0 flex-1">
        <p className="truncate font-medium text-heading">{item.restaurant.name}</p>
        <p className="truncate text-sm text-subtle">
          <time dateTime={item.visit.visitDate} className="tabular">
            {formatDayShort(item.visit.visitDate)}
          </time>
          {` · ${recommendedBy}`}
        </p>
      </div>
      {item.total !== null && (
        <span className="tabular shrink-0 font-display text-2xl font-semibold text-heading">{formatScore(item.total)}</span>
      )}
    </Link>
  )
}

const MAX_AVATARS = 4

function AvatarStack({ ids, people }: { ids: string[]; people: People }) {
  return (
    <span className="flex shrink-0 -space-x-2">
      {ids.slice(0, MAX_AVATARS).map((id) => {
        const person = people.get(id)
        if (!person) return null
        return (
          <span key={id} className="rounded-full ring-2 ring-surface">
            <Avatar profile={{ display_name: person.name, avatar_url: person.avatarUrl, avatar_emoji: person.avatarEmoji }} size="sm" />
          </span>
        )
      })}
    </span>
  )
}

const ACTION_UI: Record<SheetAction['key'], { label: string; icon: LucideIcon; variant: 'primary' | 'secondary' | 'danger' }> = {
  again: { label: ca.wishlist.again, icon: RotateCcw, variant: 'primary' },
  withdraw: { label: ca.wishlist.withdraw, icon: UserRoundMinus, variant: 'secondary' },
  remove: { label: ca.wishlist.remove, icon: Trash2, variant: 'danger' },
}

type SheetProps = { item: Item; groupId: string; actions: SheetAction[]; othersToo: boolean }

function WishSheet({ onClose, ...props }: SheetProps & { onClose: () => void }) {
  const [working, startTransition] = useTransition()
  return (
    <BottomSheet labelledBy="wish-sheet-title" locked={working} onClose={onClose}>
      <WishSheetBody {...props} working={working} startTransition={startTransition} />
    </BottomSheet>
  )
}

function WishSheetBody({
  item,
  groupId,
  actions,
  othersToo,
  working,
  startTransition,
}: SheetProps & { working: boolean; startTransition: TransitionStartFunction }) {
  const close = useCloseSheet()
  const [running, setRunning] = useState<SheetAction['key'] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const r = item.restaurant

  function run(action: SheetAction) {
    setError(null)
    setRunning(action.key)
    startTransition(async () => {
      const result: ActionState =
        action.scope === null ? await wantToGo(groupId, r.id) : await removeFromWishlist(groupId, r.id, action.scope)
      if (result.error) setError(result.error)
      else close()
    })
  }

  return (
    <>
      <div className="flex items-center gap-3 rounded-xl bg-surface-2 px-3 py-2.5">
        <Flag code={r.cuisineOrigin} />
        <div className="min-w-0 flex-1">
          <h2 id="wish-sheet-title" className="truncate font-medium text-heading">
            {r.name}
          </h2>
          {r.city && <p className="truncate text-sm text-subtle">{r.city}</p>}
        </div>
      </div>

      <div className="mt-4 flex flex-col gap-2">
        <ErrorText>{error}</ErrorText>
        {actions.map((action) => {
          const { label, icon: Icon, variant } = ACTION_UI[action.key]
          return (
            <Button key={action.key} type="button" variant={variant} disabled={working} onClick={() => run(action)}>
              <Icon size={20} aria-hidden />
              {working && running === action.key ? ca.wishlist.working : label}
            </Button>
          )
        })}
        {actions.some((a) => a.scope === 'all') && othersToo && (
          <p className="text-center text-xs text-subtle">{ca.wishlist.removeAllHint}</p>
        )}
        <Button type="button" variant="ghost" onClick={close} disabled={working}>
          {ca.common.cancel}
        </Button>
      </div>
    </>
  )
}
