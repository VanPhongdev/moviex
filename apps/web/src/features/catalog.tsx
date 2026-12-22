import { availability } from '../services/presentation'
import { useEffect, useRef, useState } from 'react'
import { Link, useLocation, useSearchParams } from 'react-router-dom'
import { motion, useReducedMotion } from 'framer-motion'
import { ChevronLeft, ChevronRight, Info, Pause, Play, Search, Star } from 'lucide-react'
import {
  detail,
  episodes,
  me,
  watch,
  type Film,
  type Label,
  type Page,
  type Detail,
  type Recent,
} from '../services/models'
import { useData, useSession } from '../services/session'
import { Modal, Bookmark, Button, Card, Carousel, Empty, Pager, Poster, Result, Shelf } from '../ui'

export const genresUrl = '/genres?limit=100'
export const countriesUrl = '/countries?limit=100'
export const kindName = (film: Film) => (film.kind === 'MOVIE' ? 'Phim lẻ' : 'Phim bộ')
export function Facts({ film }: { film: Film }) {
  return (
    <div className="facts row">
      {film.ratingAverage != null && (
        <span className="row text-amber-300">
          <Star size={17} fill="currentColor" />
          {film.ratingAverage.toFixed(1)} ({film.ratingCount})
        </span>
      )}
      <b>{film.ageRating}</b>
      {film.releaseYear}
      <span>•</span>
      {kindName(film)}
      {film.durationSeconds && <span>{Math.ceil(film.durationSeconds / 60)} phút</span>}
      {film.quality && <b>{film.quality}</b>}
      {film.genres.map((g) => (
        <Link key={g.id} to={'/browse?genre=' + g.slug}>
          {g.name}
        </Link>
      ))}
    </div>
  )
}
export function WatchButton({ film, home = false }: { film?: Detail; home?: boolean }) {
  const guest = !useSession((s) => s.user)
  const recent = useData<Page<Recent>>(
    home
      ? me + '/continue-watching'
      : me + '/history?movieId=' + encodeURIComponent(film?.id ?? '') + '&limit=100',
    true,
    home || !!film?.playable,
  )
  if (!film) return null
  const playable = episodes(film).filter((e) => e.playable)
  const resume = recent.data?.items.find((item) => item.movieId === film.id)
  const continued =
    resume && !resume.completed && resume.percent > 0 && playable.find((e) => e.id === resume.episodeId)
  const episode = continued || (guest && playable.find((e) => e.demoPlayable)) || playable[0]
  if (!episode) return <span className="muted">{availability(film, guest)}</span>
  const target = watch(episode.id)
  return (
    <Link
      className="btn primary"
      to={guest && !episode.demoPlayable ? '/login?next=' + encodeURIComponent(target) : target}
    >
      <Play fill="currentColor" />
      {continued ? 'Tiếp tục xem' : guest && episode.demoPlayable ? 'Xem demo' : 'Xem ngay'}
    </Link>
  )
}
type Slide = Pick<Film, 'id' | 'slug' | 'title'>
type Banner = { id: string; title: string; description: string | null; assetId: string | null; movie: Slide }
function Hero({ featured, banners, waitingForHistory }: { featured: Film[]; banners: Banner[]; waitingForHistory: boolean }) {
  const films: Slide[] = [
    ...banners.map((b) => b.movie),
    ...featured.filter((f) => !banners.some((b) => b.movie.id === f.id)),
  ].slice(0, 6)
  const [index, set] = useState(0)
  const [paused, pause] = useState(false)
  const [focus, setFocus] = useState(false)
  const reduced = useReducedMotion()
  const selected = index < films.length ? index : 0
  const banner = banners[selected]
  const slide = films[selected]
  const info = useData<Detail>('/movies/' + slide.slug)
  const current = info.data ?? featured.find((f) => f.id === slide.id)
  const hero = useRef<HTMLElement>(null)
  const [hover, point] = useState(false)
  const [visible, see] = useState(true)
  const [idle, allow] = useState(true)
  useEffect(() => {
    const update = () => allow(!document.hidden && !document.querySelector('dialog[open],.previewCard'))
    const mutations = new MutationObserver(update)
    mutations.observe(document.body, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ['open'],
    })
    document.addEventListener('visibilitychange', update)
    update()
    const observer =
      typeof IntersectionObserver === 'undefined'
        ? null
        : new IntersectionObserver(([entry]) => see(entry.isIntersecting))
    observer?.observe(hero.current!)
    return () => {
      mutations.disconnect()
      observer?.disconnect()
      document.removeEventListener('visibilitychange', update)
    }
  }, [])
  const [previous, remember] = useState<number>()
  function changeSlide(i: number, manual = true) {
    if (manual) pause(true)
    if (!reduced && i !== selected) remember(selected)
    else remember(undefined)
    set(i)
  }
  useEffect(() => {
    if (previous === undefined) return
    if (reduced) {
      remember(undefined)
      return
    }
    const node = hero.current!.querySelector<HTMLElement>('.back.current')
    const image = node?.querySelector('img')
    let stale = false,
      timer = 0
    function fade() {
      if (stale) return
      node?.classList.add('decoded')
      timer = window.setTimeout(() => remember(undefined), reduced ? 0 : 420)
    }
    if (image) void image.decode().then(fade, fade)
    else fade()
    return () => {
      stale = true
      clearTimeout(timer)
    }
  }, [previous, slide.id, current?.backdropId, reduced])
  useEffect(() => {
    if (paused || focus || hover || !visible || !idle || reduced || films.length < 2) return
    const timer = setTimeout(() => changeSlide((selected + 1) % films.length, false), 8000)
    return () => clearTimeout(timer)
  }, [paused, focus, reduced, films.length, selected, hover, visible, idle])
  const start = useRef<React.Touch | null>(null)
  const old = previous === undefined ? undefined : films[previous]
  return (
    <section
      className="hero"
      ref={hero}
      onPointerEnter={(e) => {
        if (e.pointerType === 'mouse') point(true)
      }}
      onPointerLeave={() => point(false)}
      aria-label="Phim nổi bật"
      onTouchStart={(e) => {
        start.current = e.touches.length === 1 ? e.touches[0] : null
      }}
      onTouchCancel={() => {
        start.current = null
      }}
      onTouchEnd={(e) => {
        const from = start.current,
          to = e.changedTouches[0]
        start.current = null
        if (!from || films.length < 2) return
        const dx = from.clientX - to.clientX
        if (Math.abs(dx) >= 40 && Math.abs(dx) > Math.abs(from.clientY - to.clientY))
          changeSlide((selected + Math.sign(dx) + films.length) % films.length)
      }}
      onFocus={() => setFocus(true)}
      onBlur={(e) => setFocus(e.relatedTarget instanceof Node && e.currentTarget.contains(e.relatedTarget))}
    >
      {old && previous !== undefined && (
        <div aria-hidden className="back">
          <Poster
            film={featured.find((f) => f.id === old.id) ?? old}
            wide
            banner={banners[previous]?.assetId}
          />
        </div>
      )}
      <div key={slide.id} className={'back current' + (old ? ' pendingImage' : '')}>
        <Poster film={current ?? slide} wide banner={banner?.assetId} priority />
      </div>
      <motion.div
        className="heroText"
        key={banner?.id ?? slide.id}
        initial={reduced ? false : { opacity: 0, y: 10 }}
        transition={{ duration: reduced ? 0 : 0.18 }}
        animate={{ opacity: 1, y: 0 }}
      >
        <div className="eyebrow">
          <i aria-hidden="true">X</i> Phim nổi bật
        </div>
        <h1>{banner?.title || slide.title}</h1>
        {current && <Facts film={current} />}
        <p>
          {banner?.description && banner.description !== 'Ảnh minh họa MovieX'
            ? banner.description
            : info.data?.synopsis}
        </p>
        <div className="row">
          <WatchButton film={info.data} home />
          <Link className={current?.playable ? 'btn glass' : 'btn primary'} to={detail(slide.slug)}>
            <Info />
            Chi tiết
          </Link>
          <Bookmark id={slide.id} deferStatus={waitingForHistory} />
        </div>
      </motion.div>
      {films.length > 1 && (
        <div
          className="heroNav row"
          onKeyDown={(e) => {
            if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
              e.preventDefault()
              changeSlide((selected + (e.key === 'ArrowLeft' ? -1 : 1) + films.length) % films.length)
            }
          }}
        >
          {!reduced && (
            <Button
              className="round"
              aria-label={paused ? 'Tự chuyển' : 'Tạm dừng'}
              onClick={(e) => {
                pause(!paused)
                e.currentTarget.blur()
              }}
            >
              {paused ? <Play size={16} /> : <Pause size={16} />}
            </Button>
          )}
          <Button
            className="round"
            aria-label="Phim trước"
            onClick={() => changeSlide((selected + films.length - 1) % films.length)}
          >
            <ChevronLeft />
          </Button>
          {films.map((f, i) => (
            <button
              key={banners[i]?.id ?? f.id}
              aria-label={banners[i]?.title || f.title}
              aria-pressed={i === selected}
              className="dot"
              onClick={() => changeSlide(i)}
            >
              <Poster
                wide
                film={featured.find((item) => item.id === f.id) ?? f}
                banner={banners[i]?.assetId}
              />
            </button>
          ))}
          <Button
            className="round"
            aria-label="Phim sau"
            onClick={() => changeSlide((selected + 1) % films.length)}
          >
            <ChevronRight />
          </Button>
        </div>
      )}
    </section>
  )
}
export function RecentCard({ item }: { item: Recent }) {
  return (
    <Link className="card recent" to={watch(item.episodeId)}>
      <Poster film={item} wide />
      <progress aria-label="Đã xem" max={100} value={item.percent} />
      <h3>{item.title}</h3>
      <p>
        {item.episodeNumber > 0 ? 'Mùa ' + item.seasonNumber + ' · Tập ' + item.episodeNumber + ' · ' : ''}
        {Math.round(item.percent)}%
      </p>
    </Link>
  )
}
export function Home() {
  const { user } = useSession()
  const featured = useData<Page<Film>>('/movies/featured')
  const banners = useData<Page<Banner>>('/banners/active?limit=6', false, true, 60000)
  const recent = useData<Page<Recent>>(me + '/continue-watching', true)
  const waitingForHistory = !!user && recent.isPending && !recent.isPaused
  // Start both public requests with history so the hero and first cards share one bookmark batch.
  const trending = '/movies/trending'
  const latest = '/movies/latest'
  useData<Page<Film>>(trending, false, waitingForHistory)
  useData<Page<Film>>(latest, false, waitingForHistory)
  const genres = useData<Page<Label>>(genresUrl)
  return (
    <>
      {featured.isPaused || banners.isPaused ? (
        <Empty>Đang ngoại tuyến. Hãy kết nối lại để tải phim.</Empty>
      ) : featured.isPending || banners.isPending ? (
        <div className="hero" aria-label="Đang tải phim nổi bật" />
      ) : (
        <Result query={featured}>
          {(data) =>
            data.items.length || banners.data?.items.length ? (
              <Hero waitingForHistory={waitingForHistory} banners={banners.data?.items ?? []} featured={data.items} />
            ) : (
              <h1 className="pt-24 wrap">Khám phá phim</h1>
            )
          }
        </Result>
      )}
      <div className="wrap home">
        {waitingForHistory ? (
          <div className="rail railPlaceholder" aria-label="Đang tải danh sách" />
        ) : (
          <>
            {user && (
              <Result query={recent}>
                {(data) =>
                  data.items.length > 0 && (
                    <Carousel title="Tiếp tục xem" more="/history">
                      {data.items.map((row) => (
                        <RecentCard key={row.episodeId} item={row} />
                      ))}
                    </Carousel>
                  )
                }
              </Result>
            )}
            <Shelf title="Top 10 thịnh hành" path={trending} more="/browse?feed=trending" top />
            <Shelf title="Mới cập nhật" path={latest} more="/browse?sort=latest" />
            {user && !!recent.data?.items.length && (
              <Shelf defer title="Gợi ý cho bạn" path={me + '/recommendations'} />
            )}
            <Shelf defer title="Phim lẻ" path="/movies?kind=MOVIE" more="/movies" />
            <Shelf defer title="Phim bộ" path="/movies?kind=TV_SERIES" more="/series" />
            {user && <Shelf defer title="Danh sách của tôi" path={me + '/bookmarks'} more="/my-list" />}
            {genres.data?.items.slice(0, 12).map((g) => (
              <Shelf
                defer
                key={g.id}
                title={g.name}
                path={'/movies?genre=' + g.slug}
                more={'/browse?genre=' + g.slug}
              />
            ))}
            {!featured.data?.total && featured.isSuccess && (
              <Link to="/browse" className="btn">
                Khám phá kho phim
              </Link>
            )}
          </>
        )}
      </div>
    </>
  )
}

export function filters(params: URLSearchParams, path: string) {
  const result = new URLSearchParams()
  for (const name of ['q', 'year', 'kind', 'genre', 'country', 'releaseStatus', 'quality', 'sort', 'page']) {
    const value = params.get(name)?.trim()
    if (value) result.set(name, value)
  }
  if (path === '/movies' || path === '/series') result.set('kind', path === '/movies' ? 'MOVIE' : 'TV_SERIES')
  result.set('limit', '18')
  return result.toString()
}
function SearchField({ initial, search }: { initial: string; search: (value: string) => void }) {
  const [value, set] = useState(initial)
  const field = useRef<HTMLInputElement>(null)
  useEffect(() => set(initial), [initial])
  const [composing, compose] = useState(false)
  const [q, debounce] = useState('')
  const [show, open] = useState(false)
  const [selected, select] = useState(-1)
  useEffect(() => {
    const id = setTimeout(() => debounce(value.trim()), 300)
    return () => clearTimeout(id)
  }, [value])
  const list = useData<Page<Film>>(
    '/movies/suggestions?limit=5&q=' + encodeURIComponent(q),
    false,
    show && !!q && !composing && q === value.trim(),
  )
  const options = show && !composing && q && value.trim() === q ? list.data?.items : undefined
  return (
    <form
      className="search row"
      onSubmit={(e) => {
        e.preventDefault()
        if (composing) return
        if (options?.[selected]) {
          field.current?.form?.querySelectorAll<HTMLAnchorElement>('.suggest a')[selected]?.click()
          return
        }
        open(false)
        search(value.trim())
      }}
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget)) open(false)
      }}
      onKeyDown={(e) => {
        if (e.key === 'Escape') {
          e.preventDefault()
          open(false)
          select(-1)
          field.current?.focus()
        }
        if (e.target instanceof HTMLAnchorElement && ['ArrowUp', 'ArrowDown'].includes(e.key)) {
          e.preventDefault()
          const target = e.key === 'ArrowDown' ? e.target.nextElementSibling : e.target.previousElementSibling
          if (target instanceof HTMLElement) target.focus()
          else field.current?.focus()
        }
      }}
    >
      <input
        ref={field}
        type="search"
        onCompositionStart={() => compose(true)}
        onCompositionEnd={() => compose(false)}
        role="combobox"
        aria-expanded={!!options?.length}
        aria-autocomplete="list"
        aria-controls={options?.length ? 'suggestions' : undefined}
        aria-activedescendant={options?.[selected] ? 'suggestion-' + selected : undefined}
        onKeyDown={(e) => {
          if (!options?.length || composing || e.nativeEvent.isComposing) return
          if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
            e.preventDefault()
            select(
              e.key === 'ArrowDown'
                ? (selected + 1) % options.length
                : selected <= 0
                  ? options.length - 1
                  : selected - 1,
            )
          }
        }}
        aria-label="Tìm phim"
        placeholder="Tên phim, diễn viên, đạo diễn…"
        maxLength={100}
        value={value}
        onChange={(e) => {
          set(e.target.value)
          select(-1)
          open(true)
        }}
      />
      <Button className="primary" aria-label="Tìm kiếm">
        <Search />
      </Button>
      {!!options?.length && (
        <div className="suggest panel" id="suggestions" role="listbox">
          {options.map((f, i) => (
            <Link
              id={'suggestion-' + i}
              role="option"
              aria-selected={selected === i}
              key={f.id}
              to={detail(f.slug)}
            >
              {f.title} · {f.releaseYear}
            </Link>
          ))}
        </div>
      )}
    </form>
  )
}
const titles: Record<string, string> = {
  '/search': 'Tìm kiếm',
  '/series': 'Phim bộ',
  '/movies': 'Phim lẻ',
  '/my-list': 'Danh sách của tôi',
}
export function Browse() {
  const { pathname } = useLocation()
  const [params, set] = useSearchParams()
  const [draft, edit] = useState<URLSearchParams>()
  const expanded = !!draft
  useEffect(() => {
    const mq = matchMedia('(max-width: 1023px)')
    const close = () => edit(undefined)
    mq.addEventListener('change', close)
    return () => mq.removeEventListener('change', close)
  }, [])
  useEffect(() => edit(undefined), [params])
  const active = [...params].filter(([key]) =>
    ['genre', 'country', 'kind', 'year', 'quality', 'releaseStatus', 'q'].includes(key),
  )
  const personal = pathname === '/my-list'
  const genres = useData<Page<Label>>(genresUrl)
  const countries = useData<Page<Label>>(countriesUrl)
  const weekly = pathname === '/browse' && params.get('feed') === 'trending' && !params.has('sort')
  const query = useData<Page<Film>>(
    (personal ? me + '/bookmarks' : weekly ? '/movies/trending' : '/movies') +
      '?' +
      filters(params, pathname),
    personal,
  )
  function update(key: string, value: string) {
    const next = new URLSearchParams(draft ?? params)
    if (key === 'sort') next.delete('feed')
    if (key !== 'page') next.delete('page')
    if (value) next.set(key, value)
    else next.delete(key)
    if (draft) edit(next)
    else set(next)
  }
  function select(key: string, label: string, options: string[][]) {
    return (
      <select
        aria-label={label}
        value={(draft ?? params).get(key) ?? ''}
        onChange={(e) => update(key, e.target.value)}
      >
        <option value="">{label}</option>
        {options.map(([value, name]) => (
          <option key={value} value={value}>
            {name ?? value}
          </option>
        ))}
      </select>
    )
  }
  const controls = (
    <div id="advanced" className={'row filters advanced' + (expanded ? ' expanded' : '')}>
      {select('genre', 'Thể loại', genres.data?.items.map((g) => [g.slug, g.name]) ?? [])}
      {select('country', 'Quốc gia', countries.data?.items.map((g) => [g.slug, g.name]) ?? [])}
      {select(
        'year',
        'Năm',
        Array.from({ length: new Date().getFullYear() - 1877 }, (_, i) => [
          String(new Date().getFullYear() + 10 - i),
        ]),
      )}
      {!['/movies', '/series'].includes(pathname) &&
        select('kind', 'Loại phim', [
          ['MOVIE', 'Phim lẻ'],
          ['TV_SERIES', 'Phim bộ'],
        ])}
      {select('releaseStatus', 'Trạng thái', [
        ['UPCOMING', 'Sắp chiếu'],
        ['ONGOING', 'Đang chiếu'],
        ['COMPLETED', 'Hoàn thành'],
      ])}
      {select(
        'quality',
        'Chất lượng',
        ['SD', 'HD', 'FHD', 'UHD', '4K', '480p', '720p', '1080p', '2160p'].map((x) => [x]),
      )}
      {select('sort', 'Sắp xếp', [
        ['latest', 'Mới nhất'],
        ['popular', 'Phổ biến'],
        ['rating', 'Điểm cao'],
      ])}
      <Button onClick={() => (draft ? edit(new URLSearchParams()) : set({}))}>Đặt lại</Button>
    </div>
  )
  return (
    <div className="wrap page">
      <h1>{weekly ? 'Thịnh hành 7 ngày' : (titles[pathname] ?? 'Khám phá')}</h1>
      <SearchField initial={params.get('q') ?? ''} search={(v) => update('q', v)} />
      <div className="filterActions row">
        <Button
          aria-expanded={expanded}
          aria-controls="advanced"
          onClick={() => edit(new URLSearchParams(params))}
        >
          Bộ lọc ({active.length})
        </Button>
        {query.data && (
          <span role="status" className="muted">
            {query.data.total} phim
          </span>
        )}
        {active.map(([key, value]) => (
          <Button key={key} onClick={() => update(key, '')}>
            {(key === 'genre' ? genres : countries).data?.items.find((i) => i.slug === value)?.name ??
              (
                {
                  MOVIE: 'Phim lẻ',
                  TV_SERIES: 'Phim bộ',
                  UPCOMING: 'Sắp chiếu',
                  ONGOING: 'Đang chiếu',
                  COMPLETED: 'Hoàn thành',
                } as Record<string, string>
              )[value] ??
              value}{' '}
            ×
          </Button>
        ))}
      </div>
      {draft ? (
        <Modal title="Bộ lọc" close={() => edit(undefined)}>
          {controls}
          <div className="row">
            <Button onClick={() => edit(undefined)}>Hủy</Button>
            <Button
              className="primary"
              onClick={() => {
                set(draft)
                edit(undefined)
              }}
            >
              Áp dụng
            </Button>
          </div>
        </Modal>
      ) : (
        controls
      )}
      <Result query={query}>
        {(data) => (
          <>
            {data.items.length ? (
              <div className="cards">
                {data.items.map((f) => (
                  <Card film={f} key={f.id} />
                ))}
              </div>
            ) : (
              <Empty>
                Không có nội dung phù hợp. <Button onClick={() => set({})}>Bỏ bộ lọc</Button>
              </Empty>
            )}
            <Pager
              {...data}
              go={(n) => {
                update('page', String(n))
                const h = document.querySelector('h1')
                if (h) {
                  h.tabIndex = -1
                  h.focus()
                  h.scrollIntoView({ block: 'center' })
                }
              }}
            />
          </>
        )}
      </Result>
    </div>
  )
}
