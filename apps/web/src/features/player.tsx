import { useEffect, useRef, useState } from 'react'
import { Navigate, Link, useLocation, useNavigate, useParams } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { Monitor, SkipBack, SkipForward } from 'lucide-react'
import { episodeName } from '../services/presentation'
import { detail, episodes, me, watch, type Detail, type Settings } from '../services/models'
import {
  ApiError,
  invalidate,
  message,
  request,
  scope,
  signIn,
  toast,
  useData,
  useSession,
} from '../services/session'
import { Button, Result } from '../ui'
import { Report } from './detail'

type Ticket = {
  movieSlug: string
  expiresIn: number
  durationSeconds: number
  sources: { type: string; height: number | null; url: string }[]
  subtitles: { language: string; label: string; url: string }[]
}
type Resume = { revision: number; resumeSeconds: number; completed: boolean; durationSeconds: number }
export const resumeAt = (row: Resume) =>
  row.completed ? 0 : Math.max(0, Math.min(row.resumeSeconds, row.durationSeconds))
const history = me + '/history/'
let writes = Promise.resolve()
export function saver(id: string, initial: Resume, conflict: () => void) {
  let revision = initial.revision,
    last = -1,
    stopped = false
  const epoch = useSession.getState().epoch
  return (time: number) => {
    const seconds = Math.max(0, Math.min(initial.durationSeconds, Math.floor(time)))
    if (!Number.isFinite(seconds) || seconds === last || stopped) return
    last = seconds
    writes = writes.then(async () => {
      if (stopped || useSession.getState().epoch !== epoch) return
      try {
        const updated = await request<Resume>(history + id, 'PUT', { seconds, revision }, true)
        revision = updated.revision
        void invalidate(me + '/history', me + '/continue-watching', me + '/stats', me + '/recommendations')
      } catch (error) {
        if (error instanceof ApiError && error.status === 409) {
          stopped = true
          conflict()
          toast('Tiến độ đã thay đổi ở thiết bị khác. Hãy tải lại.')
        } else {
          last = -1
          toast(message(error))
        }
      }
    })
  }
}
const grant = (id: string, guest: boolean, signal?: AbortSignal) =>
  request<Ticket>('/episodes/' + id + (guest ? '/demo-playback' : '/playback'), 'POST', undefined, !guest, signal)
export default function Player() {
  const id = encodeURIComponent(useParams().episodeId ?? '')
  const guest = !useSession(s => s.user)
  const [attempt, retry] = useState(0)
  const query = useQuery({
    queryKey: [...scope('player/' + id, true), attempt],
    gcTime: 0,
    refetchOnWindowFocus: false,
    queryFn: async ({ signal }) => {
      if (!guest) await writes
      const ticket = await grant(id, guest, signal)
      if (guest) return { ticket, initial: { revision: 0, resumeSeconds: 0, completed: false, durationSeconds: ticket.durationSeconds } }
      const initial = await request<Resume>(history + id, 'GET', undefined, true, signal)
      return { ticket, initial }
    },
  })
  if (guest && query.error instanceof ApiError && query.error.status === 403)
    return <Navigate replace to={signIn()} />
  return (
    <div className="watchPage">
      <Result query={query}>
        {(data) => <Screen key={id + ':' + attempt} id={id} {...data} reload={() => retry((n) => n + 1)} />}
      </Result>
    </div>
  )
}
function Screen({
  id,
  ticket,
  initial,
  reload,
}: {
  id: string
  ticket: Ticket
  initial: Resume
  reload: () => void
}) {
  const guest = !useSession(s => s.user)
  const navigate = useNavigate()
  const info = useData<Detail>('/movies/' + ticket.movieSlug)
  const settings = useData<Settings>('/settings/public')
  const all = episodes(info.data).filter(e => !guest || e.demoPlayable)
  const label = (e: (typeof all)[number]) => {
    const seasons = info.data?.seasons
    const season = seasons?.find(s => s.episodes.some(item => item.id === e.id))
    return (season && seasons!.length > 1 ? 'Mùa ' + season.number + ' · ' : '') + episodeName(e)
  }
  const index = all.findIndex((e) => e.id === id)
  const previous = all[index - 1],
    next = index >= 0 ? all[index + 1] : undefined
  const video = useRef<HTMLVideoElement>(null)
  const [wide, theatre] = useState(false)
  const continued = useLocation().state?.autoNext === true
  const [auto, setAuto] = useState<boolean>(continued)
  const autoNext = auto
  const [source, choose] = useState('MP4')
  const [speed, rate] = useState(1)
  const [error, fail] = useState('')
  const [buffer, busy] = useState(true)
  const [hls, support] = useState(false)
  const [stale, block] = useState(false)
  const [save] = useState(() => guest ? () => {} : saver(id, initial, () => block(true)))
  const active = useRef(false)
  const offset = useRef(resumeAt(initial))
  const resume = useRef(continued)
  const firstAutoPlay = useRef(continued)
  const counted = useRef(false)
  const movie = info.data
  function seek(delta: number) {
    const el = video.current!
    el.currentTime = Math.min(el.duration || ticket.durationSeconds, Math.max(0, el.currentTime + delta))
  }
  useEffect(() => {
    const el = video.current!
    let mounted = true
    const controller = new AbortController()
    const renew = setInterval(
      () =>
        grant(id, guest, controller.signal).catch(() => {
          if (mounted) fail('Không gia hạn được quyền phát.')
        }),
      Math.max(ticket.expiresIn / 2, ticket.expiresIn - 60) * 1000,
    )
    function persist() {
      if (active.current) save(el.currentTime)
    }
    const interval = setInterval(() => {
      if (!el.paused) persist()
    }, 15000)
    let sending = false,
      played = 0
    const threshold = Math.min(30, ticket.durationSeconds / 2)
    const views = guest ? undefined : setInterval(async () => {
      if (el.paused || el.readyState < 2 || counted.current) return
      played += 0.5
      if (played < threshold || sending) return
      sending = true
      try {
        const result = await fetch('/media/playback/' + id + '/view', {
          method: 'POST',
          signal: controller.signal,
        })
        counted.current = result.ok
        if (!result.ok && result.status !== 409) played = 0
      } catch {
        played = 0
      } finally {
        sending = false
      }
    }, 500)
    function key(e: KeyboardEvent) {
      if (
        e.ctrlKey ||
        e.metaKey ||
        e.altKey ||
        (e.target as HTMLElement)?.closest('input,textarea,button,select,a,video,dialog,[contenteditable]') ||
        document.querySelector('dialog[open]')
      )
        return
      switch (e.key.toLowerCase()) {
        case ' ':
        case 'k':
          if (el.paused) void el.play().catch(() => toast('Hãy nhấn phát'))
          else el.pause()
          break
        case 'arrowleft':
          seek(-10)
          break
        case 'arrowright':
          seek(10)
          break
        case 'm':
          el.muted = !el.muted
          break
        case 'f':
          if (document.fullscreenEnabled)
            void el.requestFullscreen().catch(() => toast('Không thể mở toàn màn hình'))
          break
        case 't':
          theatre((v) => !v)
          break
        default:
          return
      }
      e.preventDefault()
    }
    window.addEventListener('keydown', key)
    window.addEventListener('pagehide', persist)
    return () => {
      mounted = false
      persist()
      controller.abort()
      clearInterval(renew)
      clearInterval(interval)
      clearInterval(views)
      window.removeEventListener('pagehide', persist)
      window.removeEventListener('keydown', key)
    }
  }, [id, save, ticket, guest])
  useEffect(() => {
    const el = video.current!
    let disposed = false,
      destroy = () => {}
    busy(true)
    fail('')
    const native = !!el.canPlayType('application/vnd.apple.mpegurl')
    async function attach() {
      const stream = ticket.sources.find(
        (s) =>
          (s.type === 'MP4' && source === 'MP4') ||
          (s.type === 'HLS_MASTER' && source === 'Auto') ||
          (s.type === 'HLS_VARIANT' && String(s.height) === source),
      )
      if (!stream) throw new Error()
      support(native || typeof MediaSource !== 'undefined')
      if (source === 'MP4' || native) {
        el.src = stream.url
        return
      }
      const { default: Hls } = await import('hls.js')
      if (disposed) return
      if (!Hls.isSupported()) {
        support(false)
        throw new Error()
      }
      const instance = new Hls()
      destroy = () => instance.destroy()
      instance.on(Hls.Events.ERROR, (_, data) => {
        if (data.fatal && !disposed) fail('Không thể phát HLS. Hãy thử MP4.')
      })
      instance.loadSource(stream.url)
      instance.attachMedia(el)
    }
    void attach().catch(() => {
      if (!disposed && source !== 'MP4') fail('Không thể mở nguồn phát.')
    })
    return () => {
      disposed = true
      if (el.readyState > 0) offset.current = el.currentTime
      resume.current = !el.paused
      active.current = false
      destroy()
      el.pause()
      el.removeAttribute('src')
      el.load()
    }
  }, [ticket, source])
  return (
    <section className={'stack player ' + (wide ? 'wide' : '')}>
      <h1><Link to={detail(ticket.movieSlug)}>
        ‹ {movie?.title ?? 'Chi tiết phim'} {all[index]?.number ? ' · ' + label(all[index]) : ''}
      </Link></h1>
      <div className="relative bg-black screen">
        <video
          controls
          playsInline
          ref={video}
          aria-label="Trình phát MovieX"
          preload="auto"
          onLoadedMetadata={(e) => {
            const el = e.currentTarget
            el.currentTime = offset.current
            el.playbackRate = speed
            if (resume.current) {
              resume.current = false
              if (firstAutoPlay.current) {
                el.muted = true
                firstAutoPlay.current = false
              }
              void el.play().catch(() => toast('Nhấn phát để tiếp tục'))
            }
          }}
          onPlaying={() => {
            busy(false)
            active.current = true
          }}
          onWaiting={() => busy(true)}
          onCanPlay={() => busy(false)}
          onError={(e) => {
            if (e.currentTarget.error) fail('Nguồn phát không khả dụng.')
          }}
          onPause={(e) => {
            if (active.current) save(e.currentTarget.currentTime)
          }}
          onSeeked={(e) => {
            if (active.current) save(e.currentTarget.currentTime)
          }}
          onEnded={() => {
            save(ticket.durationSeconds)
            if (autoNext && next && !stale) navigate(watch(next.id), { state: { autoNext: true } })
          }}
        >
          {ticket.subtitles.map((s) => (
            <track key={s.url} kind="subtitles" src={s.url} label={s.label} srcLang={s.language} />
          ))}
        </video>
        {buffer && !error && (
          <span role="status" className="absolute top-3 left-3 pointer-events-none">
            Đang tải video…
          </span>
        )}
      </div>
      {(error || stale) && (
        <p role="alert">
          {error || 'Tiến độ đã thay đổi, tạm dừng lưu.'} <Button onClick={reload}>Tải lại</Button>
        </p>
      )}
      <div className="row">
        {previous && (
          <Link className="btn" to={watch(previous.id)}>
            <SkipBack />
            Tập trước
          </Link>
        )}
        <Button onClick={() => seek(-10)}>−10 giây</Button>
        <Button onClick={() => seek(10)}>+10 giây</Button>
        <select
          aria-label="Tốc độ"
          value={speed}
          onChange={(e) => {
            rate(+e.target.value)
            video.current!.playbackRate = +e.target.value
          }}
        >
          {[0.5, 0.75, 1, 1.25, 1.5, 2].map((n) => (
            <option value={n} key={n}>
              {n}×
            </option>
          ))}
        </select>
        <select aria-label="Chất lượng" value={source} onChange={(e) => choose(e.target.value)}>
          <option>MP4</option>
          {hls && <option value="Auto">Auto · HLS</option>}
          {hls &&
            ticket.sources
              .filter((s) => s.type === 'HLS_VARIANT')
              .map((s) => (
                <option key={s.url} value={String(s.height)}>
                  {s.height}p
                </option>
              ))}
        </select>
        <Button aria-pressed={wide} onClick={() => theatre(!wide)}>
          <Monitor />
          Rạp phim
        </Button>
        {document.pictureInPictureEnabled && (
          <Button
            onClick={() =>
              void (
                document.pictureInPictureElement
                  ? document.exitPictureInPicture()
                  : video.current!.requestPictureInPicture()
              ).catch(() => toast('Không thể mở cửa sổ nổi'))
            }
          >
            PiP
          </Button>
        )}
        {next && (
          <>
            <Link className="btn" to={watch(next.id)}>
              Tập sau
              <SkipForward />
            </Link>
            <label>
              <input type="checkbox" checked={autoNext} onChange={(e) => setAuto(e.target.checked)} /> Tự phát
              tập sau{settings.data?.VIDEO.autoplayNext ? ' (đề xuất)' : ''}
            </label>
          </>
        )}
        {!guest && movie && <Report id={movie.id} />}
      </div>
      {all.length > 1 && <div className="row episodeList" aria-label="Chọn tập">
        {all.map(e => <Link key={e.id} className="btn" aria-current={e.id === id ? 'page' : undefined} to={watch(e.id)}>{label(e)}</Link>)}
      </div>}
      <p className="muted">
        K phát hoặc dừng · ← → tua 10 giây · M bật/tắt tiếng · F toàn màn hình · T rạp phim
      </p>
    </section>
  )
}
