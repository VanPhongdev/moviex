import { ApiError, invalidate, request, useSession } from '../services/session'
import { me } from '../services/models'

export type Ticket = {
  movieSlug: string
  expiresIn: number
  durationSeconds: number
  sources: { type: string; height: number | null; url: string }[]
  subtitles: { language: string; label: string; url: string }[]
}
export type Resume = { revision: number; resumeSeconds: number; completed: boolean; durationSeconds: number }
export type Intent = {
  speed: number
  quality: string
  language: string
  volume: number
  muted: boolean
  wide: boolean
  auto: boolean
}
export const defaults: Intent = {
  speed: 1,
  quality: 'MP4',
  language: '',
  volume: 1,
  muted: false,
  wide: false,
  auto: false,
}
export const resumeAt = (row: Resume) =>
  row.completed ? 0 : Math.max(0, Math.min(row.resumeSeconds, row.durationSeconds))
export const renewalDelay = (ttl: number) => Math.max(ttl / 2, ttl - 60) * 1000
export const sourceKey = (s: Ticket['sources'][number]) =>
  s.type === 'HLS_MASTER' ? 'Auto' : s.type === 'MP4' ? 'MP4' : String(s.height)
export function resolveSource(sources: Ticket['sources'], quality: string, hls: boolean) {
  const list = sources.filter(
    (s) => s.type === 'MP4' || (hls && ['HLS_MASTER', 'HLS_VARIANT'].includes(s.type)),
  )
  const stream = [quality, 'Auto', 'MP4'].map((key) => list.find((s) => sourceKey(s) === key)).find(Boolean)
  return { list, stream, effective: stream ? sourceKey(stream) : '' }
}
export type Tap = { side: number; at: number }
export function doubleTap(last: Tap | undefined, now: Tap) {
  return now.side !== 0 && last?.side === now.side && now.at - last.at <= 280 ? now.side * 10 : 0
}
export function clock(value: number) {
  const seconds = Math.max(0, Math.floor(value))
  return [Math.floor(seconds / 3600), Math.floor(seconds / 60) % 60, seconds % 60]
    .slice(seconds >= 3600 ? 0 : 1)
    .map((n) => String(n).padStart(2, '0'))
    .join(':')
}
const history = me + '/history/'
let writes = Promise.resolve()
export const readResume = async (id: string, signal?: AbortSignal) => {
  await writes
  signal?.throwIfAborted()
  return request<Resume>(history + id, 'GET', undefined, true, signal)
}
export function saver(id: string, initial: Resume, notify: (issue: string) => void) {
  let revision = initial.revision,
    confirmed = -1,
    stale = false,
    failed = false
  const epoch = useSession.getState().epoch
  return (time: number, retry = false) => {
    const seconds = Math.min(initial.durationSeconds, Math.max(0, Math.floor(time)))
    const current = () => useSession.getState().epoch === epoch
    const result = writes.then(async () => {
      if (stale || !current() || !Number.isFinite(seconds) || (failed && !retry)) return false
      if (confirmed === seconds && !failed) return true
      try {
        const updated = await request<Resume>(history + id, 'PUT', { seconds, revision }, true)
        confirmed = seconds
        revision = updated.revision
        failed = false
        notify('')
        void invalidate(me + '/history', me + '/continue-watching', me + '/stats', me + '/recommendations')
        return true
      } catch (error) {
        failed = true
        if (!current()) return false
        if (error instanceof ApiError && error.status === 409) {
          stale = true
          notify('Tiến độ đã thay đổi trên thiết bị khác. Tạm dừng lưu.')
          const remote = await request<Resume>(history + id, 'GET', undefined, true).catch(() => null)
          if (remote && current())
            notify('Tiến độ trên máy chủ: ' + clock(resumeAt(remote)) + '. Tải lại để dùng mốc này.')
        } else notify('Chưa lưu được tiến độ. Kiểm tra kết nối và thử lại.')
        return false
      }
    })
    writes = result.then(
      () => undefined,
      () => undefined,
    )
    return result
  }
}
