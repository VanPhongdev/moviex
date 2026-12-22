import bannerSmall from '../assets/banner-900.webp'
import bannerLarge from '../assets/banner-1672.webp'
import { useEffect, useState } from 'react'
import { Link, useLocation, useSearchParams } from 'react-router-dom'
import { motion, useReducedMotion } from 'framer-motion'
import { ChevronLeft, ChevronRight, Info, Pause, Play, Search, Star } from 'lucide-react'
import {
  art,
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
import { Bookmark, Button, Card, Carousel, Empty, Pager, Poster, Result, Shelf } from '../ui'

export const genresUrl = '/genres?limit=100'
export const countriesUrl = '/countries?limit=100'
export const kindName = (film: Film) => (film.kind === 'MOVIE' ? 'Phim lẻ' : 'Phim bộ')
export function Facts({ film }: { film: Film }) {
  return (
    <div className="facts row">
      {film.ratingAverage != null && (
        <span className="row text-amber-300">
          <Star size={17} fill="currentColor" />
          {film.ratingAverage.toFixed(1)}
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
export function WatchButton({ film }: { film?: Detail }) {
  const guest = !useSession(s => s.user)
  const playable = episodes(film).filter(e => e.playable)
  const episode = (guest && playable.find(e => e.demoPlayable)) || playable[0]
  const target = episode ? watch(episode.id) : ''
  return episode ? (
    <Link className="btn primary" to={guest && !episode.demoPlayable ? '/login?next=' + encodeURIComponent(target) : target}>
      <Play fill="currentColor" />
      {guest && episode.demoPlayable ? 'Xem demo' : 'Xem ngay'}
    </Link>
  ) : film ? (
    <span className="muted">Chưa có nguồn phát</span>
  ) : null
}
type Slide = Pick<Film, 'id' | 'slug' | 'title'>
type Banner = { id: string; title: string; description: string | null; assetId: string | null; movie: Slide }
function Hero({ featured, banners }: { featured: Film[]; banners: Banner[] }) {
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
  useEffect(() => {
    if (paused || focus || reduced || films.length < 2) return
    const timer = setInterval(() => set((i) => (i + 1) % films.length), 10000)
    return () => clearInterval(timer)
  }, [paused, focus, reduced, films.length])
  const backdrop = banner?.assetId ?? current?.backdropId
  return (
    <section
      className="hero"
      aria-label="Phim nổi bật"
      onFocus={() => setFocus(true)}
      onBlur={(e) => setFocus(e.relatedTarget instanceof Node && e.currentTarget.contains(e.relatedTarget))}
    >
      {backdrop ? (
        <img fetchPriority="high" className="back" alt="" src={art(backdrop)} />
      ) : (
        slide.slug === 'demo-movie-0' ? (
          <img className="back" fetchPriority="high" src={bannerLarge} width={1672} height={941}
            srcSet={bannerSmall + ' 900w, ' + bannerLarge + ' 1672w'} sizes="100vw" alt="" style={{ objectPosition: '68% center' }} />
        ) : (
          <div className="heroPoster">
            <Poster film={current ?? slide} />
          </div>
        )
      )}
      <motion.div
        className="heroText"
        key={banner?.id ?? slide.id}
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
      >
        <div className="eyebrow">Phim nổi bật</div>
        <h1>{banner?.title || slide.title}</h1>
        {current && <Facts film={current} />}
        <p>{banner?.description && !banner.id.startsWith('demo-banner-') ? banner.description : info.data?.synopsis}</p>
        <div className="row">
          <WatchButton film={info.data} />
          <Link className={current?.playable ? 'btn glass' : 'btn primary'} to={detail(slide.slug)}>
            <Info />
            Chi tiết
          </Link>
          <Bookmark id={slide.id} />
        </div>
      </motion.div>
      {films.length > 1 && (
        <div className="heroNav row">
          {!reduced && (
            <Button
              className="round"
              aria-label={paused ? 'Tự chuyển' : 'Tạm dừng'}
              onClick={() => {
                pause(!paused)
                setFocus(false)
              }}
            >
              {paused ? <Play size={16} /> : <Pause size={16} />}
            </Button>
          )}
          <Button
            className="round"
            aria-label="Phim trước"
            onClick={() => set((index + films.length - 1) % films.length)}
          >
            <ChevronLeft />
          </Button>
          {films.map((f, i) => (
            <button
              key={banners[i]?.id ?? f.id}
              aria-label={banners[i]?.title || f.title}
              aria-pressed={i === selected}
              className="dot"
              onClick={() => set(i)}
            />
          ))}
          <Button className="round" aria-label="Phim sau" onClick={() => set((index + 1) % films.length)}>
            <ChevronRight />
          </Button>
        </div>
      )}
    </section>
  )
}
export function RecentCard({ item }: { item: Recent }) {
  return (
    <Link className="card" to={watch(item.episodeId)}>
      <Poster film={item} />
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
  const genres = useData<Page<Label>>(genresUrl)
  return (
    <>
      {featured.isPending || banners.isPending ? (
        <div className="hero" aria-label="Đang tải phim nổi bật" />
      ) : <Result query={featured}>
        {(data) =>
          data.items.length || banners.data?.items.length ? (
            <Hero
              banners={banners.data?.items ?? []}
              featured={[...data.items].sort(
                (a, b) =>
                  Number(b.playable) - Number(a.playable) ||
                  Number(b.id === 'demo-movie-0') - Number(a.id === 'demo-movie-0'),
              )}
            />
          ) : (
            <div className="pt-24" />
          )
        }
      </Result>}
      <div className="wrap home">
        {user && (
          <Result query={recent}>
            {(data) =>
              data.items.length > 0 && (
                <Carousel title="Xem tiếp" more="/history">
                  {data.items.map((row) => (
                    <RecentCard key={row.episodeId} item={row} />
                  ))}
                </Carousel>
              )
            }
          </Result>
        )}
        <Shelf title="Top 10 thịnh hành" path="/movies/trending" more="/browse?feed=trending" top />
        <Shelf title="Mới cập nhật" path="/movies/latest" more="/browse?sort=latest" />
        <Shelf defer title="Gợi ý cho bạn" path={user ? me + '/recommendations' : '/movies/trending'} />
        <Shelf defer title="Phim nổi bật" path="/movies/featured" />
        {user && <Shelf defer title="Danh sách của tôi" path={me + '/bookmarks'} more="/my-list" />}
        {genres.data?.items.slice(0, 12).map((g) => (
          <Shelf
            defer key={g.id}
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
  useEffect(() => set(initial), [initial])
  const [q, debounce] = useState('')
  const [show, open] = useState(false)
  useEffect(() => {
    const id = setTimeout(() => debounce(value.trim()), 300)
    return () => clearTimeout(id)
  }, [value])
  const list = useData<Page<Film>>(
    '/movies/suggestions?limit=5&q=' + encodeURIComponent(q),
    false,
    show && !!q,
  )
  return (
    <form
      className="search row"
      onSubmit={(e) => {
        e.preventDefault()
        open(false)
        search(value.trim())
      }}
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget)) open(false)
      }}
      onKeyDown={(e) => {
        if (e.key === 'Escape') open(false)
      }}
    >
      <input
        type="search"
        autoFocus={location.pathname === '/search'}
        aria-label="Tìm phim"
        placeholder="Tên phim, diễn viên, đạo diễn…"
        maxLength={100}
        value={value}
        onChange={(e) => {
          set(e.target.value)
          open(true)
        }}
      />
      <Button className="primary" aria-label="Tìm kiếm">
        <Search />
      </Button>
      {show && q && value.trim() === q && !!list.data?.total && (
        <div className="suggest panel">
          {list.data.items.map((f) => (
            <Link key={f.id} to={detail(f.slug)}>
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
  const personal = pathname === '/my-list'
  const genres = useData<Page<Label>>(genresUrl)
  const countries = useData<Page<Label>>(countriesUrl)
  const weekly = pathname === '/browse' && params.get('feed') === 'trending' && !params.has('sort')
  const query = useData<Page<Film>>(
    (personal ? me + '/bookmarks' : weekly ? '/movies/trending' : '/movies') + '?' + filters(params, pathname),
    personal,
  )
  function update(key: string, value: string) {
    const next = new URLSearchParams(params)
    if (key === 'sort') next.delete('feed')
    if (key !== 'page') next.delete('page')
    if (value) next.set(key, value)
    else next.delete(key)
    set(next)
  }
  function select(key: string, label: string, options: string[][]) {
    return (
      <select aria-label={label} value={params.get(key) ?? ''} onChange={(e) => update(key, e.target.value)}>
        <option value="">{label}</option>
        {options.map(([value, name]) => (
          <option key={value} value={value}>
            {name ?? value}
          </option>
        ))}
      </select>
    )
  }
  return (
    <main className="wrap page">
      <h1>{weekly ? 'Thịnh hành 7 ngày' : titles[pathname] ?? 'Khám phá'}</h1>
      <SearchField key={params.toString()} initial={params.get('q') ?? ''} search={(v) => update('q', v)} />
      <div className="row filters">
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
        <Button onClick={() => set({})}>Đặt lại</Button>
      </div>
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
              <Empty />
            )}
            <Pager {...data} go={(n) => update('page', String(n))} />
          </>
        )}
      </Result>
    </main>
  )
}
