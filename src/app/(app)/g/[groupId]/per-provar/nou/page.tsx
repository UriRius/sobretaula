import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { Suspense } from 'react'
import { addToWishlist } from '@/app/actions/wishlist'
import { Card, PageTitle, Skeleton } from '@/components/ui/Card'
import { ca } from '@/i18n/ca'
import { getGroup } from '@/lib/queries'
import { getKnownRestaurants } from '@/lib/visits'
import { WishForm } from './WishForm'

export const metadata: Metadata = { title: 'Afegeix un restaurant' }

export default function NewWishPage({ params }: PageProps<'/g/[groupId]/per-provar/nou'>) {
  return (
    <>
      <PageTitle subtitle={ca.wishlist.newSubtitle}>{ca.wishlist.newTitle}</PageTitle>
      <Suspense fallback={<Skeleton className="h-96" />}>
        <NewWish params={params} />
      </Suspense>
    </>
  )
}

async function NewWish({ params }: Pick<PageProps<'/g/[groupId]/per-provar/nou'>, 'params'>) {
  const { groupId } = await params
  const [group, restaurants] = await Promise.all([getGroup(groupId), getKnownRestaurants()])
  if (!group) notFound()

  return (
    <Card>
      <WishForm action={addToWishlist.bind(null, groupId)} restaurants={restaurants} />
    </Card>
  )
}
