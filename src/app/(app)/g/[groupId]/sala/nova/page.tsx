import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { Suspense } from 'react'
import { createVisit } from '@/app/actions/visits'
import { Card, PageTitle, Skeleton } from '@/components/ui/Card'
import { ca } from '@/i18n/ca'
import { defaultVisitDate, today } from '@/lib/dates'
import { getGroup } from '@/lib/queries'
import { getKnownRestaurants, getWishlist } from '@/lib/visits'
import { NewRoomForm } from './NewRoomForm'

export const metadata: Metadata = { title: 'Nova sala' }

// ?restaurant=<id>: ve de «Hi anem» a «Per provar», amb el restaurant ja triat.
export default function NewRoomPage({ params, searchParams }: PageProps<'/g/[groupId]/sala/nova'>) {
  return (
    <>
      <PageTitle subtitle={ca.newRoom.subtitle}>{ca.newRoom.title}</PageTitle>
      <Suspense fallback={<Skeleton className="h-96" />}>
        <NewRoom params={params} searchParams={searchParams} />
      </Suspense>
    </>
  )
}

async function NewRoom({ params, searchParams }: PageProps<'/g/[groupId]/sala/nova'>) {
  const [{ groupId }, query] = await Promise.all([params, searchParams])
  const [group, restaurants, wishlist] = await Promise.all([getGroup(groupId), getKnownRestaurants(), getWishlist(groupId)])
  if (!group) notFound()
  const initial = restaurants.find((r) => r.id === query.restaurant) ?? null

  return (
    <Card>
      <NewRoomForm
        // Un altre restaurant triat des de la llista = un formulari nou (Activity conserva l'anterior).
        key={initial?.id ?? 'nou'}
        action={createVisit.bind(null, groupId)}
        restaurants={restaurants}
        wishlist={wishlist.pending.filter((w) => !w.openRoom).map((w) => w.restaurant)}
        initial={initial}
        defaultDate={defaultVisitDate()}
        maxDate={today()}
      />
    </Card>
  )
}
