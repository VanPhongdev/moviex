import {
  lazy, Suspense, useId, useLayoutEffect, useEffect,
  useRef,
  useState,
  type ButtonHTMLAttributes,
  type InputHTMLAttributes,
  type ReactNode,
} from 'react'
import { artwork, availability } from './services/presentation'
import { Link, useNavigate } from 'react-router-dom'
import { Check, ChevronLeft, ChevronRight, Plus, X } from 'lucide-react'
import { useQuery, useMutation, type UseQueryResult } from '@tanstack/react-query'
import { detail, me, type Film, type Page } from './services/models'
import {
  cache,
  invalidate,
  message,
  request,
  scope,
  signIn,
  toast,
  useData,
  useSession,
} from './services/session'

export function Button({ className = '', ...props }: ButtonHTMLAttributes<HTMLButtonElement>) {
  return <button title={props['aria-label']} className={'btn ' + className} {...props} />
}
export function Field({
  label,
  error,
  ...props
}: InputHTMLAttributes<HTMLInputElement> & { label: string; error?: string }) {
  const id = useId()
  const [reveal, toggle] = useState(false)
  return (
    <label>
      {label}
      <input aria-label={label} {...props} type={reveal ? 'text' : props.type} aria-describedby={error ? id : undefined} aria-invalid={!!error} />
      {props.type === 'password' && <button type="button" className="reveal" aria-label={'Hiện ' + label} aria-pressed={reveal} onClick={() => toggle(!reveal)}>{reveal ? 'Ẩn' : 'Hiện'}</button>}
      {error && <small id={id} role="alert">{error}</small>}
    </label>
  )
}
export function Modal({ title, close, children }: { title: string; close: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null)
  useLayoutEffect(() => {
    const dialog = ref.current!
    const trigger = document.activeElement
    dialog.showModal()
    return () => {
      dialog.close()
      if (trigger instanceof HTMLElement && trigger.isConnected) trigger.focus({ preventScroll: true })
    }
  }, [])
  return (
    <dialog
      ref={ref}
      onCancel={close}
      aria-label={title}
      onClick={(e) => {
        if (e.target === ref.current) {
          const rect = e.currentTarget.getBoundingClientRect()
          if (e.clientX < rect.left || e.clientX > rect.right || e.clientY < rect.top || e.clientY > rect.bottom) close()
        }
      }}
    >
      <section className="panel">
        <div className="row justify-between">
          <h2>{title}</h2>
          <Button aria-label="Đóng" onClick={close}>
            <X />
          </Button>
        </div>
        {children}
      </section>
    </dialog>
  )
}
export const Empty = ({ children = 'Không có nội dung phù hợp.' }: { children?: ReactNode }) => (
  <div className="empty" role="status">
    {children}
  </div>
)
export const Skeleton = () => (
  <div
    role="status"
    aria-label="Đang tải"
    className="h-40 rounded-xl bg-zinc-900 motion-safe:animate-pulse"
  />
)
export function Result<T>({
  query,
  children,
}: {
  query: UseQueryResult<T>
  children: (data: T) => ReactNode
}) {
  if (query.isPaused && query.data === undefined)
    return <Empty>Đang ngoại tuyến. Dữ liệu sẽ tự tải khi có mạng. <Button onClick={() => query.refetch()}>Thử lại</Button></Empty>
  if (query.isError)
    return (
      <Empty>
        {message(query.error)} <Button onClick={() => query.refetch()}>Thử lại</Button>
      </Empty>
    )
  return query.isPending ? <Skeleton /> : children(query.data)
}
export function Pager({
  page,
  totalPages,
  go,
}: {
  page: number
  totalPages: number
  go: (p: number) => void
}) {
  return totalPages <= 1 && page === 1 ? null : (
    <div className="row justify-center my-7">
      <Button disabled={page <= 1} onClick={() => go(page - 1)}>
        Trước
      </Button>
      {page} / {totalPages}
      <Button disabled={page >= totalPages} onClick={() => go(page + 1)}>
        Sau
      </Button>
    </div>
  )
}
type Pending = { id: string; signal: AbortSignal; resolve: (v: { bookmarked: boolean }) => void; reject: (e: unknown) => void }
const batches = new Map<number, Pending[]>()

function bookmarkStatus(id: string, epoch: number, signal: AbortSignal) {
  return new Promise<{ bookmarked: boolean }>((resolve, reject) => {
    const group = batches.get(epoch) ?? []
    group.push({ id, signal, resolve, reject })
    if (group.length > 1) return
    batches.set(epoch, group)
    setTimeout(async () => {
      batches.delete(epoch)
      const pending = group.filter(item => !item.signal.aborted)
      while (pending.length) {
        const batch = pending.splice(0, 50)
        try {
          if (epoch !== useSession.getState().epoch) throw new Error()
          const movieIds = [...new Set(batch.map(item => item.id))]
          const result = await request<{ items: { movieId: string; saved: boolean }[] }>(
            me + '/bookmarks/status', 'POST', { movieIds }, true)
          const states = new Map(result.items.map(item => [item.movieId, item.saved]))
          for (const item of batch) item.resolve({ bookmarked: states.get(item.id) ?? false })
        } catch (error) {
          for (const item of batch) item.reject(error)
        }
      }
    }, 150)
  })
}

export function Bookmark({ id }: { id: string }) {
  const { user, epoch } = useSession()
  const navigate = useNavigate()
  const path = me + '/bookmarks/' + id
  const status = useQuery({
    queryKey: scope(path, true), enabled: !!user,
    queryFn: ({ signal }) => bookmarkStatus(id, epoch, signal),
  })
  const saved = status.data?.bookmarked
  const key = scope(path, true)
  const action = useMutation({
    mutationFn: () => request(path, saved ? 'DELETE' : 'PUT', undefined, true),
    onMutate: async () => {
      await cache.cancelQueries({ queryKey: key })
      if (epoch === useSession.getState().epoch) cache.setQueryData(key, { bookmarked: !saved })
    },
    onError: (error) => {
      if (epoch === useSession.getState().epoch) cache.setQueryData(key, { bookmarked: saved })
      toast(message(error))
    },
    onSuccess: () => toast(saved ? 'Đã gỡ khỏi danh sách' : 'Đã lưu vào danh sách'),
    onSettled: () => invalidate(me + '/bookmarks', me + '/stats', me + '/recommendations'),
  })
  const label = saved ? 'Gỡ khỏi danh sách' : 'Thêm vào danh sách'
  return (
    <Button
      className="round bookmark"
      aria-label={label}
      title={label}
      aria-pressed={!!saved}
      disabled={action.isPending || (!!user && status.isPending)}
      onClick={() => (!user ? navigate(signIn()) : status.isError ? status.refetch() : action.mutate())}
    >
      {saved ? <Check /> : <Plus />}
    </Button>
  )
}
export function Poster({ film, wide = false, banner, priority = false }: {
  film: Parameters<typeof artwork>[0] & { title: string }
  wide?: boolean
  banner?: string | null
  priority?: boolean
}) {
  const image = artwork(film, wide, banner)
  const [failed, setFailed] = useState<string>()
  const valid = image.src && image.src !== failed
  return (
    <div className={'poster' + (wide ? ' landscape' : '') + (!valid ? ' missing' : '')}>
      {valid && <img src={image.src} srcSet={image.srcSet} sizes={image.srcSet ? '100vw' : undefined}
        fetchPriority={priority ? 'high' : 'auto'} loading={priority ? 'eager' : 'lazy'}
        width={wide ? 1672 : 323} height={wide ? 941 : 485} alt="" onError={() => setFailed(image.src)} />}
      {(!valid || image.sample) && <small>{valid ? 'Minh họa' : 'Chưa có ảnh'}</small>}
    </div>
  )
}

const QuickView = lazy(() => import('./features/QuickView'))
export function Card({ film, rank }: { film: Film; rank?: number }) {
  const [open, show] = useState(false)
  const guest = !useSession(s => s.user)
  return (
    <article className="card">
      <button className="cover" aria-label={'Xem nhanh ' + film.title} aria-haspopup="dialog" onClick={() => show(true)}>
        <Poster film={film} />
        {rank && <strong className="rank">{rank}</strong>}
        {film.quality && <span className="quality">{film.quality}</span>}
        <span className="peek">Xem nhanh</span>
      </button>
      <h3><Link to={detail(film.slug)} title={film.title}>{film.title}</Link></h3>
      <p>{film.releaseYear} · {film.kind === 'MOVIE' ? 'Phim lẻ' : 'Phim bộ'}</p>
      <p className={film.playable ? 'available' : ''}>{availability(film, guest)}</p>
      <Bookmark id={film.id} />
      {open && <Modal title={film.title} close={() => show(false)}>
        <Suspense fallback={<Skeleton />}><QuickView slug={film.slug} /></Suspense>
      </Modal>}
    </article>
  )
}
export function Carousel({ title, children, more }: { title: string; children: ReactNode; more?: string }) {
  const ref = useRef<HTMLDivElement>(null)
  const [edges, setEdges] = useState([true, true])
  function check() {
    const el = ref.current
    if (!el) return
    setEdges([el.scrollLeft < 2, el.scrollLeft + el.clientWidth >= el.scrollWidth - 2])
  }
  useEffect(() => {
    const observer = new ResizeObserver(check)
    observer.observe(ref.current!)
    check()
    return () => observer.disconnect()
  }, [children])
  function move(direction: number) {
    const el = ref.current!
    el.scrollBy({ left: direction * el.clientWidth * 0.85 })
  }
  return (
    <section className="rail">
      <div className="row mb-4">
        <h2 className="mr-auto">{title}</h2>
        {more && (
          <Link className="more" to={more}>
            Xem tất cả
          </Link>
        )}
        {!(edges[0] && edges[1]) &&
          [-1, 1].map((n, i) => (
            <Button
              key={n}
              className="round"
              disabled={edges[i]}
              onClick={() => move(n)}
              aria-label={(i ? 'Sau ' : 'Trước ') + title}
            >
              {i ? <ChevronRight /> : <ChevronLeft />}
            </Button>
          ))}
      </div>
      <div
        ref={ref}
        tabIndex={0}
        aria-label={title}
        className="track"
        onScroll={check}
        onKeyDown={(e) => {
          if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
            e.preventDefault()
            move(e.key === 'ArrowRight' ? 1 : -1)
          }
        }}
      >
        {children}
      </div>
    </section>
  )
}
export function Shelf({
  title,
  path,
  more,
  top = false,
  defer = false,
}: {
  title: string
  path: string
  more?: string
  top?: boolean
  defer?: boolean
}) {
  const marker = useRef<HTMLDivElement>(null)
  const [ready, setReady] = useState(!defer || typeof IntersectionObserver === 'undefined')
  useEffect(() => {
    if (ready || !marker.current) return
    const observer = new IntersectionObserver(entries => {
      if (entries.some(entry => entry.isIntersecting)) setReady(true)
    }, { rootMargin: '240px' })
    observer.observe(marker.current)
    return () => observer.disconnect()
  }, [ready])
  const query = useData<Page<Film>>(path, path.startsWith(me), ready)
  if (!ready || (query.isPending && !query.isPaused)) return <div ref={marker} className="rail railPlaceholder" aria-label="Đang tải danh sách" />
  return (
    <Result query={query}>
      {(data) =>
        data.items.length > 0 && (
          <Carousel title={title} more={more}>
            {(top ? data.items.slice(0, 10) : data.items).map((film, i) => (
              <Card film={film} key={film.id} rank={top ? i + 1 : undefined} />
            ))}
          </Carousel>
        )
      }
    </Result>
  )
}
