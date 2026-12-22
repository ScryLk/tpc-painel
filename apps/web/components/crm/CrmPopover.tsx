'use client'

import { useLayoutEffect, useRef, type ComponentProps, type RefObject } from 'react'
import { popoverVerticalPosition } from './popover-position'

type Props = ComponentProps<'div'> & {
  anchor: RefObject<HTMLElement | null>
  align?: 'left' | 'right'
  preferredWidth?: number
  matchAnchorWidth?: boolean
  heightLimit?: number
  onDismiss: () => void
}

const GAP = 8

export function CrmPopover({
  anchor,
  align = 'left',
  preferredWidth = 280,
  matchAnchorWidth = false,
  heightLimit = Infinity,
  onDismiss,
  className = '',
  children,
  ...props
}: Props) {
  const panel = useRef<HTMLDivElement>(null)
  const dismiss = useRef(onDismiss)
  dismiss.current = onDismiss

  useLayoutEffect(() => {
    const field = anchor.current
    const overlay = panel.current
    if (!field || !overlay) return

    const dialog = field.closest('dialog[open]')
    const viewport = window.visualViewport
    let frame = 0

    function update() {
      const fieldRect = field!.getBoundingClientRect()
      const dialogRect = dialog?.getBoundingClientRect()
      const viewportLeft = viewport?.offsetLeft ?? 0
      const viewportTop = viewport?.offsetTop ?? 0
      const viewportRight = viewportLeft + (viewport?.width ?? document.documentElement.clientWidth)
      const viewportBottom = viewportTop + (viewport?.height ?? window.innerHeight)
      const left = Math.max(viewportLeft, dialogRect?.left ?? viewportLeft) + GAP
      const right = Math.min(viewportRight, dialogRect?.right ?? viewportRight) - GAP
      const top = Math.max(viewportTop, dialogRect?.top ?? viewportTop) + GAP
      const bottom = Math.min(viewportBottom, dialogRect?.bottom ?? viewportBottom) - GAP

      const width = Math.max(0, Math.min(right - left, matchAnchorWidth ? Math.max(preferredWidth, fieldRect.width) : preferredWidth))
      overlay!.style.width = `${width}px`

      const desiredHeight = Math.min(heightLimit, overlay!.scrollHeight + overlay!.offsetHeight - overlay!.clientHeight)
      const vertical = popoverVerticalPosition({ top, bottom }, fieldRect, desiredHeight, GAP)
      const x = align === 'right' ? fieldRect.right - width : fieldRect.left

      overlay!.style.left = `${Math.min(Math.max(x, left), right - width)}px`
      overlay!.style.top = `${vertical.top}px`
      overlay!.style.maxHeight = `${vertical.maxHeight}px`
      overlay!.style.visibility = 'visible'
    }

    function schedule() {
      cancelAnimationFrame(frame)
      frame = requestAnimationFrame(update)
    }

    function scroll(event: Event) {
      if (event.target instanceof Node && overlay!.contains(event.target)) return
      if (event.target instanceof HTMLElement && event.target.contains(field!)) {
        const clip = event.target.getBoundingClientRect()
        const bounds = field!.getBoundingClientRect()
        if (bounds.bottom <= clip.top || bounds.top >= clip.bottom) {
          dismiss.current()
          return
        }
      }
      schedule()
    }

    update()
    const observer = new ResizeObserver(schedule)
    observer.observe(field)
    observer.observe(overlay)
    window.addEventListener('resize', schedule)
    document.addEventListener('scroll', scroll, true)
    viewport?.addEventListener('resize', schedule)
    viewport?.addEventListener('scroll', schedule)
    return () => {
      cancelAnimationFrame(frame)
      observer.disconnect()
      window.removeEventListener('resize', schedule)
      document.removeEventListener('scroll', scroll, true)
      viewport?.removeEventListener('resize', schedule)
      viewport?.removeEventListener('scroll', schedule)
    }
  }, [anchor, align, preferredWidth, matchAnchorWidth, heightLimit])

  return (
    <div
      {...props}
      ref={panel}
      className={'crm-scroll fixed z-[60] overflow-y-auto overscroll-contain rounded-xl border border-tpc-border-strong shadow-2xl ' + className}
      style={{ position: 'fixed', visibility: 'hidden' }}
    >
      {children}
    </div>
  )
}
