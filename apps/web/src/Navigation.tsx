import { useLayoutEffect, useRef } from 'react'
import { useLocation, useNavigationType } from 'react-router-dom'
import { useSession } from './services/session'

type Entry = {
  url: string
  y: number
  rails: Map<string, number>
  shelves: Set<string>
  movie?: string
  rail?: string
  top?: number
  control?: number
}
const entries = new Map<string, Entry>()
export const loadedShelf = (key: string, path: string) => entries.get(key)?.shelves.has(path) ?? false
const rowId = (e: Element) => e.getAttribute('aria-label') ?? ''
const buttons = 'a, button, select, input, textarea, [tabindex="0"]'
export function focusElement(node?: Element | null) {
  if (!(node instanceof HTMLElement)) return
  if (!node.matches(buttons)) node.tabIndex = -1
  node.focus({ preventScroll: true })
}

export function Navigation() {
  const current = useLocation()
  const action = useNavigationType()
  const epoch = useSession((s) => s.epoch)
  const previous = useRef(current)
  useLayoutEffect(() => {
    history.scrollRestoration = 'manual'
    entries.clear()
    return () => entries.clear()
  }, [epoch])
  useLayoutEffect(() => {
    const last = previous.current
    previous.current = current
    const { key, pathname, search, hash } = current
    if (pathname.startsWith('/admin')) return
    const url = pathname + search
    const stored = entries.get(key)
    const pop = action === 'POP' && stored?.url === url ? stored : undefined
    const queryOnly = last.pathname === pathname && last.search !== search
    const heading = () => document.querySelector<HTMLElement>('main h1')
    const tracks = () => Array.from(document.querySelectorAll<HTMLElement>('.track'))
    let restoring = !!pop
    let frame = 0
    const snapshot = (event?: Event) => {
      if (restoring || document.querySelector('dialog[open]')) return
      const node =
        event?.type === 'click' && event.target instanceof Element
          ? event.target.closest(buttons)
          : document.activeElement
      const card = node?.closest<HTMLElement>('[data-movie]')
      const visible =
        card && card.getBoundingClientRect().bottom > 0 && card.getBoundingClientRect().top < innerHeight
      const anchor = visible
        ? card
        : Array.from(document.querySelectorAll<HTMLElement>('[data-movie]')).find((el) => {
            const rect = el.getBoundingClientRect()
            return rect.top >= 60 && rect.top < innerHeight && rect.left >= 0 && rect.left < innerWidth
          })
      entries.set(key, {
        url,
        y: scrollY,
        rails: new Map(tracks().map((el) => [rowId(el), el.scrollLeft])),
        shelves: new Set(
          Array.from(document.querySelectorAll<HTMLElement>('[data-shelf]'), (el) => el.dataset.shelf!),
        ),
        rail: rowId(anchor?.closest('.track') ?? document.body),
        movie: anchor?.dataset.movie,
        top: anchor?.getBoundingClientRect().top,
        control: anchor && node ? Array.from(anchor.querySelectorAll(buttons)).indexOf(node) : -1,
      })
      if (entries.size > 80) entries.delete(entries.keys().next().value!)
    }
    const schedule = () => {
      cancelAnimationFrame(frame)
      frame = requestAnimationFrame(() => snapshot())
    }
    const stop = () => {
      restoring = false
      observer.disconnect()
      clearTimeout(timeout)
      clearTimeout(correction)
    }
    const observer = new MutationObserver(() => restore(false))
    let timeout = 0,
      correction = 0
    function restore(final: boolean) {
      if (pop) {
        const row = tracks().find((el) => rowId(el) === pop.rail)
        const anchor = Array.from((row ?? document).querySelectorAll<HTMLElement>('[data-movie]')).find(
          (el) => el.dataset.movie === pop.movie,
        )
        if (!final && (!heading() || (pop.movie && !anchor) || (pop.rail && !row))) return
        observer.disconnect()
        clearTimeout(timeout)
        for (const track of tracks())
          track.scrollTo({ left: pop.rails.get(rowId(track)) ?? 0, behavior: 'instant' })
        if (anchor && row) {
          const box = anchor.getBoundingClientRect()
          const bounds = row.getBoundingClientRect()
          if (box.right < bounds.left || box.left > bounds.right)
            row.scrollLeft = anchor.offsetLeft - row.offsetLeft
        }
        const align = () =>
          window.scrollTo({
            top:
              anchor && pop.top !== undefined
                ? scrollY + anchor.getBoundingClientRect().top - pop.top
                : pop.y,
            behavior: 'instant',
          })
        align()
        focusElement(anchor?.querySelectorAll<HTMLElement>(buttons)[pop.control ?? -1] ?? row ?? heading())
        correction = window.setTimeout(() => {
          if (restoring) align()
          stop()
        }, 500)
      } else {
        const target = hash ? document.getElementById(hash.slice(1)) : heading()
        if (!target && !final) return
        stop()
        if (hash) target?.scrollIntoView()
        if (last.key !== key) focusElement(target)
      }
    }
    if (pop || hash || (!queryOnly && last.key !== key)) {
      if (!pop && !hash) window.scrollTo({ top: 0, behavior: 'instant' })
      if (!pop && action !== 'POP' && !matchMedia('(prefers-reduced-motion: reduce)').matches)
        document
          .querySelector('main')
          ?.animate([{ opacity: 0.65 }, { opacity: 1 }], { duration: 160, easing: 'ease-out' })
      observer.observe(document.body, { childList: true, subtree: true })
      timeout = window.setTimeout(() => restore(true), 3000)
      restore(false)
    }
    const events = ['wheel', 'touchstart', 'pointerdown', 'keydown']
    events.forEach((type) => window.addEventListener(type, stop, true))
    document.addEventListener('scroll', schedule, true)
    document.addEventListener('focusin', schedule, true)
    document.addEventListener('click', snapshot, true)
    return () => {
      stop()
      cancelAnimationFrame(frame)
      events.forEach((type) => window.removeEventListener(type, stop, true))
      document.removeEventListener('scroll', schedule, true)
      document.removeEventListener('focusin', schedule, true)
      document.removeEventListener('click', snapshot, true)
    }
  }, [current, action, epoch])
  return null
}
