'use client'

import { createContext, use, useRef, type ReactNode } from 'react'

const CloseSheet = createContext<() => void>(() => {})

/** Tanca el full on és (amb l'animació i el focus del `<dialog>`). */
export function useCloseSheet() {
  return use(CloseSheet)
}

/**
 * Full inferior. Muntar-lo = obrir-lo (`<dialog>` modal: focus a dins, Esc el
 * tanca, la pàgina no fa scroll). Tocar el vel també el tanca, però només si
 * el toc ha COMENÇAT al vel: el dit que l'acaba d'obrir mantenint premut
 * encara és a la pantalla. Mentre `locked` (una acció en curs), no es tanca.
 */
export function BottomSheet({
  labelledBy,
  locked = false,
  onClose,
  children,
}: {
  labelledBy: string
  locked?: boolean
  onClose: () => void
  children: ReactNode
}) {
  const dialog = useRef<HTMLDialogElement | null>(null)
  const downOnScrim = useRef(false)
  const close = () => dialog.current?.close()

  return (
    <dialog
      ref={(el) => {
        dialog.current = el
        if (el && !el.open) el.showModal()
      }}
      aria-labelledby={labelledBy}
      onClose={onClose}
      onCancel={(e) => {
        if (locked) e.preventDefault()
      }}
      onContextMenu={(e) => e.preventDefault()}
      onPointerDown={(e) => {
        downOnScrim.current = e.target === e.currentTarget
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget && downOnScrim.current && !locked) e.currentTarget.close()
      }}
      className="fixed inset-0 m-0 h-dvh max-h-none w-full max-w-none border-0 bg-scrim p-0 backdrop:bg-transparent"
    >
      <div className="animate-sheet-up absolute inset-x-0 bottom-0 mx-auto max-w-lg rounded-t-card border border-b-0 border-line-subtle bg-surface px-4 pt-3 pb-[calc(1rem+env(safe-area-inset-bottom))] shadow-raised">
        <div aria-hidden className="mx-auto mb-4 h-1 w-10 rounded-full bg-line" />
        <CloseSheet value={close}>{children}</CloseSheet>
      </div>
    </dialog>
  )
}
