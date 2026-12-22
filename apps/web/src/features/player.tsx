import { useEffect, useRef, useState } from 'react'
import { Navigate, Link, useBlocker, useNavigate, useParams } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { episodeName } from '../services/presentation'
import { detail, watch, type Detail, type Settings } from '../services/models'
import { ApiError, request, scope, signIn, toast, useData, useSession } from '../services/session'
import { Button, Modal, Result } from '../ui'
import { Report } from './detail'
import { Deck, NativeFallback } from './Deck'
import {
  defaults,
  readResume,
  renewalDelay,
  resolveSource,
  resumeAt,
  saver,
  type Intent,
  type Resume,
  type Ticket,
} from './playback'
export { resumeAt } from './playback'
const grant = (id: string, guest: boolean, signal?: AbortSignal) =>
  request<Ticket>(
    '/episodes/' + id + (guest ? '/demo-playback' : '/playback'),
    'POST',
    undefined,
    !guest,
    signal,
  )

export default function Player() {
  const id = encodeURIComponent(useParams().episodeId ?? '')
  const guest = !useSession((s) => s.user)
  const [intent, set] = useState(defaults)
  const [attempt, retry] = useState(0)
  const autoplay = useRef('')
  const query = useQuery({
    queryKey: [...scope('player/' + id, true), attempt],
    gcTime: 0,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
    queryFn: async ({ signal }) => {
      const ticket = await grant(id, guest, signal)
      const initial = guest
        ? { revision: 0, resumeSeconds: 0, completed: false, durationSeconds: ticket.durationSeconds }
        : await readResume(id, signal)
      return { ticket, initial }
    },
  })
  if (guest && query.error instanceof ApiError && query.error.status === 403)
    return <Navigate replace to={signIn()} />
  return (
    <div className="watchPage">
      <Result query={query}>
        {(data) => (
          <Screen
            key={id + ':' + attempt}
            id={id}
            {...data}
            intent={intent}
            start={autoplay.current === id}
            prepare={(target) => {
              autoplay.current = target
            }}
            update={(patch) => set((i) => ({ ...i, ...patch }))}
            reload={() => {
              autoplay.current = ''
              retry((n) => n + 1)
            }}
          />
        )}
      </Result>
    </div>
  )
}

function Screen({
  id,
  ticket,
  initial,
  intent,
  update,
  start,
  prepare,
  reload,
}: {
  id: string
  ticket: Ticket
  initial: Resume
  intent: Intent
  update: (patch: Partial<Intent>) => void
  start: boolean
  prepare: (id: string) => void
  reload: () => void
}) {
  const guest = !useSession((s) => s.user)
  const navigate = useNavigate()
  const movie = useData<Detail>('/movies/' + ticket.movieSlug).data
  const settings = useData<Settings>('/settings/public')
  const all =
    movie?.seasons.flatMap((s) =>
      s.episodes.map((e) => ({ ...e, season: s.number, allowed: e.playable && (!guest || e.demoPlayable) })),
    ) ?? []
  const label = (e: (typeof all)[number]) =>
    (movie && movie.seasons.length > 1 ? 'Mùa ' + e.season + ' · ' : '') + episodeName(e)
  const index = all.findIndex((e) => e.id === id)
  const previous = all[index - 1],
    next = index >= 0 ? all[index + 1] : undefined
  const video = useRef<HTMLVideoElement>(null)
  const active = useRef(false),
    mounted = useRef(false),
    offset = useRef(resumeAt(initial)),
    resume = useRef(start)
  const [paused, pause] = useState(true)
  const [error, fail] = useState(''),
    [issue, warn] = useState('')
  const [buffer, busy] = useState(false),
    [offline, disconnect] = useState(!navigator.onLine)
  const [denied, revoke] = useState(false),
    [attempt, retry] = useState(0)
  const invalidated = useRef(false)
  const [count, seconds] = useState<number>()
  const [engine, support] = useState(true)
  const [saving, flush] = useState(false)
  const [ask, confirm] = useState(false)
  const [ended, finish] = useState(false)
  const generation = useRef(0)
  const reconnect = useRef(false)
  const pendingPosition = useRef<number | undefined>(undefined)
  const [save] = useState(() =>
    guest
      ? async () => true
      : saver(id, initial, (text) => {
          if (mounted.current) warn(text)
        }),
  )
  const { list, stream, effective } = resolveSource(ticket.sources, intent.quality, engine)
  const blocker = useBlocker(!guest && !denied)
  const switching = blocker.state === 'blocked'
  const cancel = () => seconds(undefined)
  function move() {
    if (next?.allowed && !switching && !denied) {
      cancel()
      prepare(next.id)
      navigate(watch(next.id))
    }
  }
  function persist(repeat = false) {
    const el = video.current
    if (el && active.current) pendingPosition.current = el.ended ? ticket.durationSeconds : el.currentTime
    return pendingPosition.current === undefined
      ? Promise.resolve(true)
      : save(pendingPosition.current, repeat)
  }
  useEffect(() => {
    if (blocker.state !== 'blocked') return
    let ignore = false
    cancel()
    video.current?.pause()
    flush(true)
    void persist().then((ok) => {
      if (ignore) return
      flush(false)
      if (ok) blocker.proceed()
      else confirm(true)
    })
    return () => {
      ignore = true
    }
  }, [blocker])
  useEffect(() => {
    if (count === undefined) return
    if (!intent.auto || document.hidden || !next?.allowed || error || denied || issue || offline) {
      cancel()
      return
    }
    if (count === 0) {
      move()
      return
    }
    const timer = setTimeout(() => seconds(count - 1), 1000)
    const escape = (e: KeyboardEvent) => {
      if (e.key === 'Escape') cancel()
    }
    document.addEventListener('keydown', escape)
    return () => {
      clearTimeout(timer)
      document.removeEventListener('keydown', escape)
    }
  }, [count, next?.allowed, intent.auto, denied, error, issue, offline])
  useEffect(() => {
    const el = video.current!
    invalidated.current = false
    prepare('')
    mounted.current = true
    const controller = new AbortController()
    let renew = 0,
      played = 0,
      sent = false,
      sending = false
    function schedule(ttl: number) {
      renew = window.setTimeout(async () => {
        if (invalidated.current) return
        try {
          const ticket = await grant(id, guest, controller.signal)
          if (!controller.signal.aborted) schedule(ticket.expiresIn)
        } catch (e) {
          if (controller.signal.aborted || invalidated.current) return
          if (e instanceof ApiError && [401, 403, 404, 503].includes(e.status)) revoke(true)
          else fail('Không gia hạn được quyền phát.')
        }
      }, renewalDelay(ttl))
    }
    schedule(ticket.expiresIn)
    const interval = setInterval(() => {
      if (!el.paused) void persist()
    }, 15000)
    const threshold = Math.min(30, ticket.durationSeconds / 2)
    const views = guest
      ? undefined
      : setInterval(async () => {
          if (invalidated.current || el.paused || el.readyState < 2 || sent || el.seeking) return
          played += 0.5
          if (played < threshold || sending) return
          sending = true
          try {
            const r = await fetch('/media/playback/' + id + '/view', {
              method: 'POST',
              signal: controller.signal,
            })
            sent = r.ok
            if (!sent && r.status !== 409) played = 0
          } catch {
            played = 0
          } finally {
            sending = false
          }
        }, 500)
    function hide() {
      if (document.hidden) {
        cancel()
        void persist()
      }
    }
    function leave() {
      void persist()
    }
    function online() {
      disconnect(!navigator.onLine)
      if (!navigator.onLine) cancel()
    }
    function size() {
      el.parentElement?.style.setProperty('--vh', (window.visualViewport?.height ?? innerHeight) + 'px')
    }
    size()
    window.visualViewport?.addEventListener('resize', size)
    window.addEventListener('online', online)
    window.addEventListener('offline', online)
    window.addEventListener('pagehide', leave)
    document.addEventListener('visibilitychange', hide)
    return () => {
      mounted.current = false
      invalidated.current = true
      controller.abort()
      clearTimeout(renew)
      clearInterval(interval)
      clearInterval(views)
      window.visualViewport?.removeEventListener('resize', size)
      window.removeEventListener('online', online)
      window.removeEventListener('offline', online)
      window.removeEventListener('pagehide', leave)
      document.removeEventListener('visibilitychange', hide)
    }
  }, [id, guest, ticket])
  useEffect(() => {
    if (denied) {
      invalidated.current = true
      video.current?.pause()
      return
    }
    const el = video.current!
    const epoch = ++generation.current
    const controller = new AbortController()
    let destroy = () => {},
      waiting = 0,
      timeout = 0
    const valid = () => generation.current === epoch
    function clear() {
      clearTimeout(waiting)
      clearTimeout(timeout)
      busy(false)
    }
    function wait() {
      clear()
      waiting = window.setTimeout(() => busy(true), 300)
      const time = el.currentTime
      timeout = window.setTimeout(() => {
        if (valid() && time === el.currentTime) fail('Video không tiến triển. Hãy thử lại hoặc đổi nguồn.')
      }, 10000)
    }
    function ready() {
      clear()
      if (!el.error) fail('')
    }
    function metadata() {
      if (!valid()) return
      el.currentTime = Math.min(offset.current, el.duration || ticket.durationSeconds)
      try {
        el.playbackRate = intent.speed
      } catch {
        el.playbackRate = 1
        toast('Tốc độ không hỗ trợ, đang dùng 1×')
      }
      try {
        el.volume = intent.volume
      } catch {
        /* Thiết bị quản lý âm lượng. */
      }
      el.muted = intent.muted
      if (resume.current) {
        resume.current = false
        void el.play().catch(() => {
          if (valid()) toast('Nhấn Phát để tiếp tục')
        })
      }
    }
    async function refresh() {
      clear()
      if (controller.signal.aborted || reconnect.current || !navigator.onLine) {
        if (valid()) fail('Nguồn phát không khả dụng.')
        return
      }
      reconnect.current = true
      try {
        await grant(id, guest, controller.signal)
        if (valid()) retry((n) => n + 1)
      } catch (e) {
        if (!valid()) return
        if (e instanceof ApiError && [401, 403, 404, 503].includes(e.status)) revoke(true)
        else fail('Không thể kiểm tra quyền phát.')
      }
    }
    async function attach() {
      fail('')
      wait()
      if (!stream) {
        fail('Không có nguồn phù hợp.')
        return
      }
      const native = el.canPlayType('application/vnd.apple.mpegurl')
      support(!!native || typeof MediaSource !== 'undefined')
      if (effective === 'MP4' || native) {
        el.src = stream.url
        return
      }
      const { default: Hls } = await import('hls.js')
      if (!valid()) return
      if (!Hls.isSupported()) {
        support(false)
        return
      }
      const instance = new Hls()
      destroy = () => instance.destroy()
      instance.on(Hls.Events.ERROR, (_, event) => {
        if (valid() && event.fatal) void refresh()
      })
      instance.loadSource(stream.url)
      instance.attachMedia(el)
    }
    el.addEventListener('waiting', wait)
    el.addEventListener('playing', ready)
    el.addEventListener('canplay', ready)
    el.addEventListener('loadedmetadata', metadata)
    el.addEventListener('error', refresh)
    void attach().catch(() => {
      if (valid()) fail('Không thể phát HLS. Thử MP4.')
    })
    return () => {
      generation.current++
      controller.abort()
      clear()
      el.removeEventListener('waiting', wait)
      el.removeEventListener('playing', ready)
      el.removeEventListener('canplay', ready)
      el.removeEventListener('loadedmetadata', metadata)
      el.removeEventListener('error', refresh)
      if (el.readyState > 0) {
        offset.current = el.currentTime
        resume.current = !el.paused
      } else if (active.current && pendingPosition.current !== undefined)
        offset.current = pendingPosition.current
      active.current = false
      destroy()
      el.pause()
      el.removeAttribute('src')
      el.load()
    }
  }, [id, stream, attempt, guest, denied])
  useEffect(() => {
    const tracks = video.current!.textTracks
    for (const track of Array.from(tracks))
      track.mode = track.language === intent.language ? 'showing' : 'disabled'
  }, [intent.language, stream, attempt])
  return (
    <section className={'stack player ' + (intent.wide ? 'wide' : '')}>
      <h1>
        <Link to={detail(ticket.movieSlug)}>
          ‹ {movie?.title ?? 'Chi tiết phim'} {all[index] ? ' · ' + label(all[index]) : ''}
        </Link>
      </h1>
      <div className="relative bg-black screen" tabIndex={0} role="region" aria-label="Điều khiển phim">
        <video
          controls
          playsInline
          ref={video}
          aria-label="Trình phát MovieX"
          preload="auto"
          onTimeUpdate={(e) => {
            if (active.current) pendingPosition.current = e.currentTarget.currentTime
          }}
          onPlaying={() => {
            pause(false)
            active.current = true
            finish(false)
            cancel()
          }}
          onPause={() => {
            pause(true)
            void persist()
          }}
          onSeeking={() => {
            cancel()
            finish(false)
          }}
          onSeeked={(e) => {
            if (!active.current && Math.abs(e.currentTarget.currentTime - offset.current) > 0.1)
              active.current = true
            void persist()
          }}
          onEnded={async () => {
            finish(true)
            const ok = await save(ticket.durationSeconds)
            if (
              ok &&
              mounted.current &&
              video.current?.ended &&
              intent.auto &&
              next?.allowed &&
              !document.hidden
            )
              seconds(5)
          }}
        >
          {!denied &&
            ticket.subtitles.map((s) => (
              <track key={s.url} kind="subtitles" src={s.url} label={s.label} srcLang={s.language} />
            ))}
        </video>
        {!denied && (
          <NativeFallback video={video}>
            <Deck
              video={video}
              intent={intent}
              update={update}
              sources={list}
              quality={effective}
              tracks={ticket.subtitles}
              choose={(quality) => {
                reconnect.current = false
                cancel()
                update({ quality })
              }}
              pinned={buffer || !!error || offline || count !== undefined}
              paused={paused}
              cancel={cancel}
            />
          </NativeFallback>
        )}
        {(offline || buffer || error || denied) && (
          <div role="status" className="playState">
            {denied ? 'Quyền phát đã bị thu hồi.' : offline ? 'Đang ngoại tuyến' : error || 'Đang tải video…'}
            {!denied && error && !offline && (
              <Button
                onClick={() => {
                  reconnect.current = false
                  retry((n) => n + 1)
                }}
              >
                Thử lại
              </Button>
            )}
          </div>
        )}
        {count !== undefined && (
          <div className="playState">
            Tập sau trong {count}s <Button onClick={cancel}>Hủy</Button>
            <Button className="primary" onClick={move}>
              Xem ngay
            </Button>
          </div>
        )}
      </div>
      {effective !== intent.quality && (
        <p>
          Thiếu {intent.quality}. Đang dùng {effective || 'nguồn dự phòng'}.
        </p>
      )}
      {intent.language && !ticket.subtitles.some((t) => t.language === intent.language) && (
        <p>Tập này không có phụ đề đã chọn. CC tắt.</p>
      )}
      {issue && (
        <p role="alert">
          {issue} <Button onClick={() => void persist(true)}>Thử lưu</Button>{' '}
          <Button onClick={reload}>Tải lại</Button>
        </p>
      )}
      {ask && blocker.state === 'blocked' && (
        <Modal
          title="Tiến độ chưa lưu"
          close={() => {
            confirm(false)
            blocker.reset()
          }}
        >
          <p>{issue}</p>
          <Button
            onClick={() => {
              confirm(false)
              blocker.reset()
            }}
          >
            Ở lại
          </Button>
          <Button
            disabled={saving}
            onClick={async () => {
              flush(true)
              if (await persist(true)) blocker.proceed()
              flush(false)
            }}
          >
            Thử lại
          </Button>
          <Button onClick={() => blocker.proceed()}>Rời và bỏ mốc</Button>
        </Modal>
      )}
      <div className="row">
        {all.length > 0 && (
          <>
            <Button
              disabled={!previous?.allowed || switching || denied}
              title={previous && label(previous)}
              onClick={() => navigate(watch(previous.id))}
            >
              Tập trước
            </Button>
            <Button
              disabled={!next?.allowed || switching || denied}
              title={next && label(next)}
              onClick={() => next && navigate(watch(next.id))}
            >
              Tập sau
            </Button>
            <label>
              <input
                type="checkbox"
                checked={intent.auto}
                onChange={(e) => update({ auto: e.target.checked })}
              />{' '}
              Tự phát tập sau{settings.data?.VIDEO.autoplayNext ? ' (đề xuất)' : ''}
            </label>
          </>
        )}
        {!guest && movie && <Report id={movie.id} />}
        {ended && !next?.allowed && (
          <Link className="btn primary" to={detail(ticket.movieSlug)}>
            Về chi tiết
          </Link>
        )}
      </div>
      {all.length > 0 && (
        <div className="row episodeList" aria-label="Chọn tập">
          {all.map((e) => (
            <Button
              key={e.id}
              disabled={!e.allowed || switching || denied || e.id === id}
              aria-current={e.id === id ? 'page' : undefined}
              onClick={() => navigate(watch(e.id))}
            >
              {label(e)}
              {!e.allowed ? ' · Khóa' : ''}
            </Button>
          ))}
        </div>
      )}
      <p className="muted">
        Space/K phát hoặc dừng · ← → tua 10 giây · ↑ ↓ âm lượng · M bật/tắt tiếng · F toàn màn hình · T rạp
        phim
      </p>
    </section>
  )
}
