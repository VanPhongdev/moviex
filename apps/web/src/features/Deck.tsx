import { Component, useEffect, useRef, useState, type ReactNode, type RefObject } from 'react'
import {
  Maximize,
  Minimize,
  Monitor,
  Pause,
  PictureInPicture2,
  Play,
  RotateCcw,
  RotateCw,
  Volume2,
  VolumeX,
} from 'lucide-react'
import { toast } from '../services/session'
import { clock, doubleTap, sourceKey, type Intent, type Tap, type Ticket } from './playback'

type Ref = RefObject<HTMLVideoElement | null>
export class NativeFallback extends Component<{ video: Ref; children: ReactNode }> {
  state = { failed: false }
  static getDerivedStateFromError() {
    return { failed: true }
  }
  componentDidCatch() {
    if (this.props.video.current) this.props.video.current.controls = true
  }
  render() {
    return this.state.failed ? null : this.props.children
  }
}
type Props = {
  video: Ref
  intent: Intent
  update: (patch: Partial<Intent>) => void
  tracks: Ticket['subtitles']
  sources: Ticket['sources']
  quality: string
  choose: (value: string) => void
  pinned: boolean
  cancel: () => void
  paused: boolean
}
export function Deck({
  video,
  intent,
  update,
  tracks,
  sources,
  quality,
  choose,
  pinned,
  cancel,
  paused,
}: Props) {
  const [time, at] = useState(0)
  const [duration, total] = useState(0)
  const [loaded, buffer] = useState(0)
  const [drag, preview] = useState<number>()
  const dragging = useRef(false)
  const canceled = useRef(false)
  const [full, fullscreen] = useState(false)
  const [pip, floating] = useState(false)
  const [fixed, lock] = useState(false)
  const [awake, wake] = useState(true)
  const [focused, focus] = useState(false)
  const [activity, tick] = useState(0)
  const [native, fallback] = useState(false)
  const lastVolume = useRef(1)
  const bar = useRef<HTMLDivElement>(null)
  const patch = useRef(update)
  patch.current = update
  useEffect(() => {
    const v = video.current!
    const frame = v.parentElement!
    const refresh = () => {
      at(v.currentTime)
      total(Number.isFinite(v.duration) ? v.duration : 0)
      buffer(v.buffered.length ? v.buffered.end(v.buffered.length - 1) : 0)
    }
    const audio = () => {
      if (v.volume > 0) lastVolume.current = v.volume
      patch.current({ volume: v.volume, muted: v.muted })
    }
    const enter = () => floating(true)
    const leave = () => {
      floating(false)
      frame.focus({ preventScroll: true })
    }
    const resize = () => {
      fullscreen(document.fullscreenElement === frame)
      if (!document.fullscreenElement) frame.focus({ preventScroll: true })
    }
    const os = () => {
      v.controls = true
      fallback(true)
    }
    const custom = () => {
      v.controls = false
      fallback(false)
    }
    const reset = () => {
      if (dragging.current) canceled.current = true
      dragging.current = false
      preview(undefined)
    }
    const events = ['timeupdate', 'durationchange', 'loadedmetadata', 'progress', 'emptied']
    events.forEach((name) => v.addEventListener(name, refresh))
    v.addEventListener('volumechange', audio)
    v.addEventListener('enterpictureinpicture', enter)
    v.addEventListener('leavepictureinpicture', leave)
    v.addEventListener('webkitbeginfullscreen', os)
    v.addEventListener('webkitendfullscreen', custom)
    document.addEventListener('fullscreenchange', resize)
    window.addEventListener('resize', reset)
    refresh()
    custom()
    return () => {
      v.controls = true
      events.forEach((name) => v.removeEventListener(name, refresh))
      v.removeEventListener('volumechange', audio)
      v.removeEventListener('enterpictureinpicture', enter)
      v.removeEventListener('leavepictureinpicture', leave)
      v.removeEventListener('webkitbeginfullscreen', os)
      v.removeEventListener('webkitendfullscreen', custom)
      document.removeEventListener('fullscreenchange', resize)
      window.removeEventListener('resize', reset)
    }
  }, [video])
  useEffect(() => {
    wake(true)
    if (paused || pinned || focused || drag !== undefined) return
    const timer = setTimeout(() => wake(false), 3000)
    return () => clearTimeout(timer)
  }, [paused, pinned, focused, drag, activity])
  const show = () => {
    wake(true)
    tick((n) => n + 1)
  }
  function toggle() {
    const v = video.current!
    if (v.paused) void v.play().catch(() => toast('Nhấn Phát để tiếp tục'))
    else v.pause()
  }
  function seek(value: number) {
    cancel()
    if (duration) video.current!.currentTime = Math.min(duration, Math.max(0, value))
  }
  function volume(n: number) {
    const v = video.current!
    const value = Math.max(0, Math.min(n, 1))
    try {
      v.volume = value
    } catch {
      lock(true)
    }
    if (Math.abs(v.volume - value) > 0.001) lock(true)
    else v.muted = !value
  }
  function mute() {
    const v = video.current!
    if (!v.volume) volume(lastVolume.current)
    else v.muted = !v.muted
  }
  function expand() {
    const frame = video.current!.parentElement!
    if (document.fullscreenEnabled)
      void (document.fullscreenElement ? document.exitFullscreen() : frame.requestFullscreen()).catch(() =>
        toast('Không thể mở toàn màn hình'),
      )
  }
  useEffect(() => {
    const v = video.current!,
      frame = v.parentElement!
    let point: { x: number; y: number; id: number } | undefined, last: Tap | undefined
    function down(e: PointerEvent) {
      if (!e.isPrimary || e.target !== v || v.controls) {
        point = last = undefined
        return
      }
      point = { x: e.clientX, y: e.clientY, id: e.pointerId }
      show()
    }
    function reset() {
      point = last = undefined
    }
    function move(e: PointerEvent) {
      if (point && Math.hypot(point.x - e.clientX, point.y - e.clientY) > 8) reset()
      if (e.pointerType === 'mouse') show()
    }
    function up(e: PointerEvent) {
      move(e)
      if (!point || e.pointerId !== point.id || e.target !== v) return
      point = undefined
      const r = v.getBoundingClientRect(),
        x = (e.clientX - r.left) / r.width
      const tap = { at: performance.now(), side: x < 0.35 ? -1 : x > 0.65 ? 1 : 0 }
      const delta = doubleTap(last, tap)
      last = delta ? undefined : tap
      if (delta) seek(v.currentTime + delta)
    }
    function key(e: KeyboardEvent) {
      if (e.key === 'Escape' && dragging.current) {
        canceled.current = true
        dragging.current = false
        preview(undefined)
        e.preventDefault()
        return
      }
      if (
        v.controls ||
        e.target !== frame ||
        e.ctrlKey ||
        e.metaKey ||
        e.altKey ||
        e.shiftKey ||
        e.isComposing ||
        document.querySelector('dialog[open]')
      )
        return
      switch (e.key.toLowerCase()) {
        case ' ':
        case 'k':
          toggle()
          break
        case 'arrowleft':
          seek(v.currentTime - 10)
          break
        case 'arrowright':
          seek(v.currentTime + 10)
          break
        case 'm':
          mute()
          break
        case 'arrowup':
          volume(v.volume + 0.05)
          break
        case 'arrowdown':
          volume(v.volume - 0.05)
          break
        case 't':
          update({ wide: !intent.wide })
          break
        case 'f':
          expand()
          break
        default:
          return
      }
      e.preventDefault()
      show()
    }
    frame.addEventListener('focus', show)
    frame.addEventListener('keydown', key)
    frame.addEventListener('pointerdown', down)
    frame.addEventListener('pointermove', move)
    frame.addEventListener('pointerup', up)
    frame.addEventListener('pointercancel', reset)
    return () => {
      frame.removeEventListener('focus', show)
      frame.removeEventListener('keydown', key)
      frame.removeEventListener('pointerdown', down)
      frame.removeEventListener('pointermove', move)
      frame.removeEventListener('pointerup', up)
      frame.removeEventListener('pointercancel', reset)
    }
  }, [duration, intent.wide, video])
  const position = drag ?? time
  const silent = intent.muted || !intent.volume
  const lang = tracks.some((t) => t.language === intent.language) ? intent.language : ''
  return (
    <div
      className="deck"
      ref={bar}
      hidden={native}
      data-awake={awake || pinned || paused || focused}
      onFocus={() => {
        show()
        focus(true)
      }}
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget)) focus(false)
      }}
    >
      <div className="scrub">
        <progress aria-label="Đã tải" value={loaded} max={duration || 1} />
        <input
          type="range"
          min={0}
          max={duration}
          step=".1"
          disabled={!duration}
          aria-label="Tua đến"
          aria-valuetext={clock(position) + ' / ' + clock(duration)}
          value={position}
          onKeyDown={(e) => {
            canceled.current = false
            if (e.key === 'Home' || e.key === 'End') {
              e.preventDefault()
              seek(e.key === 'Home' ? 0 : duration)
            }
          }}
          onPointerDown={(e) => {
            canceled.current = false
            dragging.current = true
            e.currentTarget.setPointerCapture(e.pointerId)
            preview(time)
          }}
          onChange={(e) => {
            if (canceled.current) return
            if (dragging.current) preview(+e.target.value)
            else seek(+e.target.value)
          }}
          onPointerCancel={() => {
            canceled.current = true
            dragging.current = false
            preview(undefined)
          }}
          onPointerUp={(e) => {
            if (dragging.current) seek(+e.currentTarget.value)
            dragging.current = false
            preview(undefined)
          }}
        />
        <output aria-live="off">
          {clock(position)} / {clock(duration)}
        </output>
      </div>
      <div className="transport">
        <button aria-label={paused ? 'Phát' : 'Tạm dừng'} onClick={toggle}>
          {paused ? <Play /> : <Pause />}
        </button>
        <button aria-label="Lùi 10 giây" disabled={!duration} onClick={() => seek(time - 10)}>
          <RotateCcw />
          10
        </button>
        <button aria-label="Tiến 10 giây" disabled={!duration} onClick={() => seek(time + 10)}>
          <RotateCw />
          10
        </button>
        <button aria-label={silent ? 'Bật tiếng' : 'Tắt tiếng'} aria-pressed={silent} onClick={mute}>
          {silent ? <VolumeX /> : <Volume2 />}
        </button>
        {!fixed ? (
          <input
            aria-label="Âm lượng"
            type="range"
            min={0}
            max={100}
            value={silent ? 0 : Math.round(intent.volume * 100)}
            onChange={(e) => volume(+e.target.value / 100)}
          />
        ) : (
          <small>Âm lượng hệ thống</small>
        )}
        <button
          aria-label="Rạp phim"
          aria-pressed={intent.wide}
          onClick={() => update({ wide: !intent.wide })}
        >
          <Monitor />
        </button>
        {document.pictureInPictureEnabled && (
          <button
            aria-label="Cửa sổ nổi"
            aria-pressed={pip}
            onClick={() =>
              void (pip ? document.exitPictureInPicture() : video.current!.requestPictureInPicture()).catch(
                () => toast('Không thể mở cửa sổ nổi'),
              )
            }
          >
            <PictureInPicture2 />
          </button>
        )}
        {document.fullscreenEnabled && (
          <button aria-label="Toàn màn hình" aria-pressed={full} onClick={expand}>
            {full ? <Minimize /> : <Maximize />}
          </button>
        )}
      </div>
      <div className="playOptions">
        <select
          aria-label="Tốc độ"
          value={intent.speed}
          onChange={(e) => {
            const speed = +e.target.value
            try {
              video.current!.playbackRate = speed
              update({ speed })
            } catch {
              toast('Không hỗ trợ tốc độ này')
            }
          }}
        >
          {[0.5, 0.75, 1, 1.25, 1.5, 2].map((n) => (
            <option key={n} value={n}>
              {n}×
            </option>
          ))}
        </select>
        <select aria-label="Chất lượng" value={quality} onChange={(e) => choose(e.target.value)}>
          {sources.map((s) => (
            <option key={s.url} value={sourceKey(s)}>
              {s.type === 'HLS_VARIANT' ? s.height + 'p' : sourceKey(s)}
            </option>
          ))}
        </select>
        {!!tracks.length && (
          <select aria-label="Phụ đề" value={lang} onChange={(e) => update({ language: e.target.value })}>
            <option value="">CC tắt</option>
            {tracks.map((t) => (
              <option key={t.url} value={t.language}>
                {t.label}
              </option>
            ))}
          </select>
        )}
      </div>
    </div>
  )
}
