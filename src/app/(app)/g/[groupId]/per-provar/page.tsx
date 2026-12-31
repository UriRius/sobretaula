import { Bookmark, Plus } from 'lucide-react'
import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { Suspense } from 'react'
import { ButtonLink } from '@/components/ui/Button'
import { Card, PageTitle, Skeleton } from '@/components/ui/Card'
import { ca } from '@/i18n/ca'
import { requireUser } from '@/lib/auth'
import { getGroup } from '@/lib/queries'
import { getWishlist } from '@/lib/visits'
import { WishlistView } from './WishlistView'

export const metadata: Metadata = { title: 'Per provar' }

export default function WishlistPage({ params }: PageProps<'/g/[groupId]/per-provar'>) {
  return (
    <>
      <PageTitle subtitle={ca.wishlist.subtitle}>{ca.wishlist.title}</PageTitle>
      <Suspense fallback={<Skeleton className="h-96" />}>
        <Wishlist params={params} />
      </Suspense>
    </>
  )
}

async function Wishlist({ params }: Pick<PageProps<'/g/[groupId]/per-provar'>, 'params'>) {
  const [{ groupId }, user] = await Promise.all([params, requireUser()])
  const group = await getGroup(groupId)
  if (!group) notFound()
  const { pending, visited, people } = await getWishlist(groupId)

  return (
    <div className="flex flex-col gap-5">
      <ButtonLink href={`/g/${groupId}/per-provar/nou`} size="lg" variant={pending.length ? 'secondary' : 'primary'} className="w-full">
        <Plus size={22} aria-hidden />
        {ca.wishlist.add}
      </ButtonLink>

      {pending.length === 0 && (
        <Card className="flex flex-col items-center gap-2 py-8 text-center">
          <span className="flex h-12 w-12 items-center justify-center rounded-full bg-surface-2 text-label">
            <Bookmark size={24} aria-hidden />
          </span>
          <p className="font-display text-lg font-semibold text-heading">{ca.wishlist.emptyTitle}</p>
          <p className="text-subtle">{ca.wishlist.emptyText}</p>
        </Card>
      )}

      <WishlistView
        groupId={groupId}
        me={user.id}
        isAdmin={group.role === 'admin'}
        pending={pending}
        visited={visited}
        people={people}
      />
    </div>
  )
}
