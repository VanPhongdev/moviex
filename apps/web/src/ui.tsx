import {
  useEffect,
  useRef,
  useState,
  type ButtonHTMLAttributes,
  type InputHTMLAttributes,
  type ReactNode,
} from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Check, ChevronLeft, ChevronRight, Plus, X } from 'lucide-react'
import { useQuery, useMutation, type UseQueryResult } from '@tanstack/react-query'
import { art, detail, me, type Film, type Page } from './services/models'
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
  return <button className={'btn ' + className} {...props} />
}
export function Field({
  label,
  error,
  ...props
}: InputHTMLAttributes<HTMLInputElement> & { label: string; error?: string }) {
  return (
    <label>
      {label}
      <input {...props} aria-invalid={!!error} />
      {error && <small role="alert">{error}</small>}
    </label>
  )
}
export function Modal({ title, close, children }: { title: string; close: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const dialog = ref.current!
    dialog.showModal()
    return () => dialog.close()
  }, [])
  return (
    <dialog
      ref={ref}
      onCancel={close}
      aria-label={title}
      onClick={(e) => {
        if (e.target === ref.current) close()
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
const illustrations = import.meta.glob<string>('./assets/poster-*.webp', { eager: true, query: '?url', import: 'default' })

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
export function Poster({ film }: { film: Pick<Film, 'slug' | 'title'> & { posterId?: string | null } }) {
  const [failed, setFailed] = useState(false)
  const index = /^demo-movie-[0-9]$/.test(film.slug) ? Number(film.slug.at(-1)) : -1
  if (film.posterId && !failed)
    return (
      <img
        className="poster"
        alt={film.title}
        src={art(film.posterId)}
        loading="lazy"
        onError={() => setFailed(true)}
      />
    )
  return (
    <div
      role="img"
      aria-label={'Minh họa ' + film.title}
      className={'poster ' + (index >= 0 ? 'illustration' : 'missing')}
    >
      {index >= 0 && <img src={illustrations['./assets/poster-' + index + '.webp']} width={323} height={485} loading="lazy" alt="" />}
      {index < 0 && film.title}
      <small>{index < 0 ? 'Chưa có ảnh' : 'Minh họa'}</small>
    </div>
  )
}
export function Card({ film, rank }: { film: Film; rank?: number }) {
  return (
    <article className="card">
      <Link to={detail(film.slug)}>
        <div className="relative overflow-hidden rounded-xl">
          <Poster film={film} />
          {rank && <strong className="rank">{rank}</strong>}
          {film.quality && <span className="quality">{film.quality}</span>}
        </div>
        <h3>{film.title}</h3>
        <p>
          {film.releaseYear} · {film.kind === 'MOVIE' ? 'Phim lẻ' : 'Phim bộ'}
        </p>
      </Link>
      <Bookmark id={film.id} />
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
  if (!ready || query.isPending) return <div ref={marker} className="rail" style={{ minHeight: 320 }} aria-label="Đang tải danh sách" />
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
