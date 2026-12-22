import { useEffect, useLayoutEffect, useRef, useState, type PointerEvent } from 'react'
import { createPortal } from 'react-dom'
import { Link, useLocation } from 'react-router-dom'
import { X } from 'lucide-react'
import { Bookmark, Button, Poster } from '../ui'
import { detail, type Detail, type Film } from '../services/models'
import { useData } from '../services/session'
import { WatchButton } from './catalog'
import { focusElement } from '../Navigation'

export const hoverDelay = 260
export const leaveDelay = 140
export function clampPanel(center: number, size: number, start: number, end: number) {
  return Math.max(start, Math.min(center - size / 2, end - size))
}

export function usePreview() {
  const location = useLocation()
  const root = useRef<HTMLElement>(null)
  const timer = useRef(0)
  const [listening, listen] = useState(false)
  const [mode, set] = useState<'hover' | 'keys' | null>(null)
  const [open, show] = useState(false)
  const touch = useRef<{ x: number; y: number; id: number } | undefined>(undefined)
  const blocked = useRef(false)
  const cancel = () => clearTimeout(timer.current)
  function close() {
    cancel()
    set(null)
    listen(false)
  }
  function reveal(keys: boolean) {
    if (
      !root.current?.isConnected ||
      document.querySelector('dialog[open]') ||
      (!keys && document.querySelector('.previewCard:focus-within'))
    )
      return
    document.dispatchEvent(new Event('movie-preview-close'))
    set(keys ? 'keys' : 'hover')
  }
  const quick = () => {
    close()
    focusElement(root.current?.querySelector('button.cover'))
    show(true)
  }
  useEffect(() => {
    show(false)
    set(null)
    listen(false)
    return cancel
  }, [location.key])
  useEffect(() => {
    if (!listening && !mode) return
    const el = root.current!
    const dismiss = close
    const interrupt = () => {
      if (touch.current) blocked.current = true
      dismiss()
    }
    const down = (e: globalThis.PointerEvent) => {
      if (!e.isPrimary) blocked.current = true
      if (!el.contains(e.target as Node) && !(e.target as Element)?.closest('.previewCard')) dismiss()
    }
    const escape = (e: KeyboardEvent) => {
      if (e.key === 'Escape') dismiss()
    }
    document.addEventListener('movie-preview-close', dismiss)
    document.addEventListener('scroll', interrupt, true)
    document.addEventListener('pointerdown', down, true)
    document.addEventListener('keydown', escape)
    window.addEventListener('resize', interrupt)
    window.visualViewport?.addEventListener('resize', interrupt)
    return () => {
      document.removeEventListener('movie-preview-close', dismiss)
      document.removeEventListener('scroll', interrupt, true)
      document.removeEventListener('pointerdown', down, true)
      document.removeEventListener('keydown', escape)
      window.removeEventListener('resize', interrupt)
      window.visualViewport?.removeEventListener('resize', interrupt)
    }
  }, [mode, listening])
  function leave() {
    cancel()
    timer.current = window.setTimeout(() => {
      if (!root.current?.matches(':focus-within') && !document.querySelector('.previewCard:focus-within'))
        close()
    }, leaveDelay)
  }
  function move(e: PointerEvent) {
    const point = touch.current
    if (point && (point.id !== e.pointerId || Math.hypot(point.x - e.clientX, point.y - e.clientY) > 8))
      blocked.current = true
  }
  return {
    root,
    mode,
    open,
    show,
    close,
    quick,
    cancel,
    leave,
    enter(e: PointerEvent) {
      cancel()
      if (
        !mode &&
        e.pointerType === 'mouse' &&
        matchMedia('(any-hover:hover) and (any-pointer:fine)').matches
      ) {
        listen(true)
        timer.current = window.setTimeout(() => reveal(false), hoverDelay)
      }
    },
    cover: {
      onPointerDown(e: PointerEvent) {
        if (e.pointerType !== 'mouse') listen(true)
        blocked.current = !e.isPrimary
        touch.current =
          e.pointerType === 'mouse' ? undefined : { x: e.clientX, y: e.clientY, id: e.pointerId }
      },
      onPointerMove: move,
      onPointerUp(e: PointerEvent) {
        move(e)
        touch.current = undefined
        listen(false)
      },
      onPointerCancel() {
        blocked.current = true
        touch.current = undefined
        listen(false)
      },
      onClick(e: React.MouseEvent) {
        if (!e.detail) reveal(true)
        else if (!blocked.current) quick()
      },
    },
  }
}

export function Preview({ film, controller: c }: { film: Film; controller: ReturnType<typeof usePreview> }) {
  const panel = useRef<HTMLDivElement>(null)
  const query = useData<Detail>('/movies/' + encodeURIComponent(film.slug), false, film.playable)
  const { mode, root, quick, close } = c
  useLayoutEffect(() => {
    const trigger = root.current!
    const box = panel.current!
    const rect = trigger.getBoundingClientRect()
    const viewport = window.visualViewport
    const left = viewport?.offsetLeft ?? 0,
      top = viewport?.offsetTop ?? 0
    const css = getComputedStyle(box)
    const x = left + parseFloat(css.scrollMarginLeft),
      y = top + parseFloat(css.scrollMarginTop)
    const right = left + (viewport?.width ?? innerWidth) - parseFloat(css.scrollMarginRight)
    const bottom = top + (viewport?.height ?? innerHeight) - parseFloat(css.scrollMarginBottom)
    const place = () => {
      if (box.offsetHeight > bottom - y || box.offsetWidth > right - x) {
        if (mode === 'keys') quick()
        else close()
        return
      }
      box.style.left = clampPanel(rect.left + rect.width / 2, box.offsetWidth, x, right) + 'px'
      box.style.top = clampPanel(rect.top + rect.height / 2, box.offsetHeight, y, bottom) + 'px'
      box.style.transformOrigin =
        (rect.left < x + 150 ? 'left' : rect.right > right - 150 ? 'right' : 'center') + ' center'
    }
    place()
    const observer = new ResizeObserver(place)
    observer.observe(box)
    if (mode === 'keys') focusElement(box.querySelector('.openQuick'))
    return () => {
      observer.disconnect()
      if (box.contains(document.activeElement)) focusElement(trigger.querySelector('.cover'))
    }
  }, [mode, root])
  return createPortal(
    <div
      className="previewCard panel"
      ref={panel}
      role="group"
      aria-label={film.title}
      onPointerEnter={c.cancel}
      onPointerLeave={c.leave}
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget)) close()
      }}
      onKeyDown={(e) => {
        if (e.key !== 'Tab') return
        const targets = e.currentTarget.querySelectorAll<HTMLElement>('button:enabled,a')
        if (
          (e.shiftKey && e.target === targets[0]) ||
          (!e.shiftKey && e.target === targets[targets.length - 1])
        ) {
          e.preventDefault()
          focusElement(root.current?.querySelector(e.shiftKey ? '.cover' : 'h3 a'))
          close()
        }
      }}
    >
      <Poster film={film} wide />
      <div className="stack">
        <strong>{film.title}</strong>
        <small>
          {film.releaseYear} · {film.kind === 'MOVIE' ? 'Phim lẻ' : 'Phim bộ'} {film.quality}
        </small>
        <div className="row">
          <Button className="openQuick" onClick={quick}>
            Xem nhanh
          </Button>
          <Bookmark id={film.id} />
          <Link className="btn" to={detail(film.slug)}>
            Chi tiết
          </Link>
          {query.data && <WatchButton film={query.data} />}
        </div>
      </div>
      <Button className="round closePreview" aria-label="Đóng xem trước" onClick={close}>
        <X />
      </Button>
    </div>,
    document.body,
  )
}
