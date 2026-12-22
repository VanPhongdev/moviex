import { useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { Flag, Share2 } from 'lucide-react'
import { date, type Recent, me, watch, type Detail, type Page, type Settings } from '../services/models'
import { change, message, request, signIn, toast, useData, useSession } from '../services/session'
import { Bookmark, Button, Empty, Modal, Pager, Poster, Result, Shelf } from '../ui'
import { episodeName } from '../services/presentation'
import { Facts, WatchButton } from './catalog'

export function Report({ id, comment = false }: { id: string; comment?: boolean }) {
  const [open, set] = useState(false)
  const [busy, wait] = useState(false)
  const [error, setError] = useState('')
  const { user } = useSession()
  const navigate = useNavigate()
  return (
    <>
      <Button onClick={() => (user ? (setError(''), set(true)) : navigate(signIn()))}>
        <Flag size={16} />
        Báo cáo
      </Button>
      {open && (
        <Modal title="Gửi báo cáo" close={() => set(false)}>
          <form
            className="stack"
            onSubmit={async (e) => {
              e.preventDefault()
              const values = Object.fromEntries(new FormData(e.currentTarget))
              wait(true)
              try {
                await request(
                  '/reports',
                  'POST',
                  { ...values, targetId: id, target: comment ? 'comment' : 'movie' },
                  true,
                )
                toast('Đã gửi báo cáo')
                set(false)
              } catch (error) {
                setError(message(error))
              } finally {
                wait(false)
              }
            }}
          >
            <select name="type" aria-label="Lý do" defaultValue={comment ? 'ABUSE' : 'PLAYBACK'}>
              <option value="PLAYBACK">Lỗi phát video</option>
              <option value="SUBTITLE">Phụ đề</option>
              <option value="METADATA">Thông tin sai</option>
              <option value="ABUSE">Vi phạm</option>
              <option value="OTHER">Khác</option>
            </select>
            <textarea
              name="description"
              aria-label="Mô tả"
              required
              maxLength={1500}
              placeholder="Mô tả vấn đề"
            />
            {error && <p role="alert">{error}</p>}
            <Button disabled={busy} className="primary">
              Gửi báo cáo
            </Button>
          </form>
        </Modal>
      )}
    </>
  )
}
type CommentRow = {
  id: string
  body: string
  user: { displayName: string }
  parentId: string | null
  createdAt: string
}
export function Feedback({ movie }: { movie: Detail }) {
  const { user } = useSession()
  const [page, go] = useState(1)
  const [edit, set] = useState<CommentRow>()
  const [reply, respond] = useState<CommentRow>()
  const [busy, wait] = useState(false)
  const base = '/movies/' + movie.id
  const rating = useData<{ score: number | null }>(base + '/rating', true)
  const list = useData<Page<CommentRow>>(base + '/comments?page=' + page)
  const ids = list.data?.items.map((row) => row.id).join(',')
  const mine = useData<Page<CommentRow>>(me + '/comments?ids=' + ids, true, !!ids)
  const enabled = useData<Settings>('/settings/public').data?.COMMENTS_ENABLED
  const comments = base + '/comments'
  const paths = [comments, me + '/comments', me + '/stats']
  const cancel = () => {
    set(undefined)
    respond(undefined)
  }
  return (
    <section className="stack">
      <h2>
        {movie.ratingAverage === null ? 'Chưa có đánh giá' : 'Đánh giá · ' + movie.ratingAverage.toFixed(1) + ' / 10 (' + movie.ratingCount + ')'}
      </h2>
      {user ? (
        <Result query={rating}>
          {(data) => (
            <div className="row">
              <select
                aria-label="Điểm của bạn"
                value={data.score ?? ''}
                onChange={async (e) => {
                  const score = Number(e.target.value)
                  wait(true)
                  if (
                    await change(
                      base + '/rating',
                      score ? 'PUT' : 'DELETE',
                      score ? { score } : undefined,
                      '/movies',
                      me + '/stats',
                      me + '/bookmarks',
                      me + '/recommendations',
                    )
                  )
                    toast('Đã cập nhật đánh giá')
                  wait(false)
                }}
                disabled={busy}
              >
                <option value="">{data.score ? 'Gỡ điểm' : 'Chọn điểm'}</option>
                {Array.from({ length: 10 }, (_, i) => (
                  <option key={i} value={i + 1}>
                    {i + 1} / 10
                  </option>
                ))}
              </select>
            </div>
          )}
        </Result>
      ) : (
        <Link className="accent" to={signIn()}>
          Đăng nhập để đánh giá và bình luận
        </Link>
      )}
      <h2>Bình luận</h2>
      {enabled === false ? (
        <Empty>Bình luận đang tắt.</Empty>
      ) : (
        user && (
          <form
            className="stack"
            key={edit?.id ?? reply?.id ?? 'new'}
            onSubmit={async (e) => {
              e.preventDefault()
              const form = e.currentTarget
              const body = String(new FormData(form).get('body')).trim()
              if (!body || /[<>]/.test(body)) return toast('Nhập nội dung văn bản thuần.')
              wait(true)
              if (
                await change(
                  edit ? '/comments/' + edit.id : comments,
                  edit ? 'PATCH' : 'POST',
                  { body, parentId: reply?.id },
                  ...paths,
                )
              ) {
                form.reset()
                cancel()
                go(1)
                toast(edit ? 'Đã sửa bình luận' : 'Đã đăng bình luận')
              }
              wait(false)
            }}
          >
            {reply && <p>Trả lời {reply.user.displayName}</p>}
            <textarea
              aria-label="Bình luận"
              name="body"
              autoFocus={!!(edit || reply)}
              placeholder="Chia sẻ cảm nhận của bạn…"
              defaultValue={edit?.body}
              maxLength={1500}
              required
            />
            <div className="row">
              <Button disabled={busy} className="primary">
                {edit ? 'Lưu thay đổi' : 'Gửi bình luận'}
              </Button>
              {(edit || reply) && (
                <Button type="button" onClick={cancel}>
                  Hủy
                </Button>
              )}
            </div>
          </form>
        )
      )}
      <Result query={list}>
        {(data) => (
          <>
            {!data.total && <Empty>Chưa có bình luận.</Empty>}
            {data.items.map((row) => (
              <article className="panel" key={row.id}>
                <b>{row.user.displayName}</b> · {date(row.createdAt)}
                {row.parentId && (
                  <p className="muted">
                    ↳ Phản hồi{' '}
                    {data.items.find((x) => x.id === row.parentId)?.user.displayName ?? 'bình luận trước'}
                  </p>
                )}
                <p className="my-3 whitespace-pre-wrap">{row.body}</p>
                <div className="row">
                  {user && enabled && !row.parentId && (
                    <Button
                      onClick={() => {
                        set(undefined)
                        respond(row)
                      }}
                    >
                      Trả lời
                    </Button>
                  )}
                  {mine.data?.items.some((x) => x.id === row.id) && (
                    <>
                      {enabled && (
                        <Button
                          onClick={() => {
                            respond(undefined)
                            set(row)
                          }}
                        >
                          Sửa
                        </Button>
                      )}
                      <Button
                        onClick={() => {
                          if (confirm('Xóa bình luận này?'))
                            void change('/comments/' + row.id, 'DELETE', undefined, ...paths)
                        }}
                      >
                        Xóa
                      </Button>
                    </>
                  )}
                  <Report id={row.id} comment />
                </div>
              </article>
            ))}
            <Pager {...data} go={go} />
          </>
        )}
      </Result>
    </section>
  )
}
const labels: Record<string, string> = {
  ACTOR: 'Diễn viên',
  DIRECTOR: 'Đạo diễn',
  WRITER: 'Biên kịch',
  PRODUCER: 'Nhà sản xuất',
  CREW: 'Ê-kíp',
  COMPLETED: 'Hoàn thành',
  ONGOING: 'Đang chiếu',
  UPCOMING: 'Sắp chiếu',
}
function Episodes({film}: {film: Detail}) {
  const guest = !useSession(s => s.user)
  const [season, choose] = useState(0)
  const progress = useData<Page<Recent>>(me + '/history?movieId=' + encodeURIComponent(film.id) + '&limit=100', true)
  const latest = progress.data?.items[0]
  const current = film.seasons.find(s => s.number === (season || latest?.seasonNumber)) ?? film.seasons[0]
  if (!current) return <Empty>Chưa có tập nào được phát hành.</Empty>
  return <section id="episodes" className="stack episodeList">
    <div className="row"><h2>Danh sách tập</h2>
      <select aria-label="Chọn mùa" value={current.number} onChange={e => choose(Number(e.target.value))}>
        {film.seasons.map(s => <option value={s.number} key={s.id}>Mùa {s.number}</option>)}
      </select>
    </div>
    <div className="row">{current.episodes.map(e => {
      const record = progress.data?.items.find(item => item.episodeId === e.id)
      const name = episodeName(e) + (e.durationSeconds ? ' · ' + Math.ceil(e.durationSeconds / 60) + ' phút' : '')
      return e.playable ? <Link key={e.id} aria-current={e.id === latest?.episodeId ? 'true' : undefined}
        className="btn" to={guest && !e.demoPlayable ? '/login?next=' + encodeURIComponent(watch(e.id)) : watch(e.id)}>
        {name}{record && ' · ' + Math.round(record.percent) + '%'}{guest && !e.demoPlayable && ' · Đăng nhập'}
      </Link> : <span className="muted" key={e.id}>{name} · Chưa có nguồn</span>
    })}</div>
  </section>
}

export function Movie() {
  const { slug = '' } = useParams()
  const query = useData<Detail>('/movies/' + encodeURIComponent(slug))
  const [trailer, show] = useState(false)
  return (
    <div className="wrap page">
      <Result query={query}>
        {(film) => (
          <>
            <div className="detailBack"><Poster film={film} wide priority /></div>
            <div className="detail">
              <Poster film={film} />
              <section className="stack">
                <h1>{film.title}</h1>
                {film.originalTitle && <p>{film.originalTitle}</p>}
                <Facts film={film} />
                <div className="row">
                  <WatchButton film={film} />
                  <Bookmark id={film.id} />
                  {film.seasons.length > 0 && <a className="btn" href="#episodes">Chọn tập</a>}
                  {film.trailerId && <Button onClick={() => show(true)}>Trailer</Button>}
                  <Button
                    onClick={() =>
                      navigator.clipboard.writeText(location.origin + location.pathname).then(
                        () => toast('Đã sao chép liên kết'),
                        () => toast('Không thể sao chép'),
                      )
                    }
                  >
                    <Share2 size={16} />
                    Chia sẻ
                  </Button>
                  <Report id={film.id} />
                </div>
                <p>{film.synopsis}</p>
                <p className="muted">
                  {[
                    film.countries.map((c) => c.name).join(', '),
                    ({vi:'Tiếng Việt',en:'Tiếng Anh',ko:'Tiếng Hàn',ja:'Tiếng Nhật'} as Record<string,string>)[film.language] ?? film.language,
                    labels[film.releaseStatus],
                    film.releaseDate,
                    film.imdbScore && 'IMDb ' + film.imdbScore,
                  ]
                    .filter(Boolean)
                    .join(' · ')}
                </p>
                <div>
                  {film.credits.map((c, i) => (
                    <p key={i}>
                      {labels[c.role]} ·{' '}
                      <Link className="accent" to={'/search?q=' + encodeURIComponent(c.person.name)}>
                        {c.person.name}
                      </Link>{' '}
                      {c.characterName}
                    </p>
                  ))}
                </div>
              </section>
            </div>
            {film.kind === 'TV_SERIES' && <Episodes film={film} />}
            {trailer && film.trailerId && (
              <Modal title="Trailer" close={() => show(false)}>
                <video controls playsInline src={'/media/trailers/' + film.trailerId} />
              </Modal>
            )}
            <Feedback movie={film} key={film.id} />
            <Shelf title="Có thể bạn cũng thích" path={'/movies/' + film.slug + '/related'} />
          </>
        )}
      </Result>
    </div>
  )
}
