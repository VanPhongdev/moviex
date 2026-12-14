import { useEffect, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { useMutation } from '@tanstack/react-query'
import type { Page } from '../services/models'
import { invalidate, message, request, useData } from '../services/session'
import { Button, Pages, Result, Table, useAll, useWrite } from './common'

type Asset = { id: string; kind: string; state: string; sizeBytes: string; references: number }
type Job = {
  id: string
  episodeId: string
  state: string
  progress: number
  attempts: number
  errorCode?: string
}
type Source = { id: string; type: string; state: string; height: number; bitrate: number; deletedAt?: string }
type Details = {
  jobs: Job[]
  sources: Source[]
  durationSeconds: number
  subtitles: { id: string; label: string; language: string }[]
}
export function ImagePreview({ id }: { id: string }) {
  const image = useData<Blob>('/admin/media/' + id + '/preview', true)
  const [url, set] = useState('')
  useEffect(() => {
    if (image.data) {
      const src = URL.createObjectURL(image.data)
      set(src)
      return () => URL.revokeObjectURL(src)
    }
  }, [image.data])
  return (
    <Result query={image}>
      {() => url && <img className="max-h-44 rounded-lg" src={url} alt="Xem trước hình ảnh" />}
    </Result>
  )
}
function Upload({ kind, episode, done }: { kind: string; episode?: string; done?: (id: string) => void }) {
  const settings = useData<{ VIDEO?: { maxUploadMiB: number } }>('/admin/settings', true, kind === 'VIDEO')
  const limit =
    kind === 'VIDEO'
      ? (settings.data?.VIDEO?.maxUploadMiB ?? 1024)
      : kind === 'TRAILER'
        ? 100
        : kind === 'SUBTITLE'
          ? 1
          : ['LOGO', 'FAVICON'].includes(kind)
            ? 2
            : 8
  const accept = ['VIDEO', 'TRAILER'].includes(kind)
    ? '.mp4'
    : kind === 'SUBTITLE'
      ? '.vtt'
      : '.png,.jpg,.jpeg'
  const [percent, set] = useState<number>()
  const [error, warn] = useState('')
  const upload = useMutation({
    mutationFn: (file: File) => {
      const body = new FormData()
      body.append('file', file)
      return request<Asset>(
        '/admin/media?kind=' + kind + (episode ? '&episodeId=' + episode : ''),
        'POST',
        body,
        true,
        undefined,
        set,
      )
    },
    onSuccess: (r) => {
      done?.(r.id)
      void invalidate('/admin/media', '/admin/jobs', '/admin/episodes')
    },
  })
  return (
    <div>
      <label>
        Tải {kind} · {accept} · tối đa {limit} MiB
        <input
          type="file"
          accept={accept}
          disabled={upload.isPending || (kind === 'VIDEO' && !settings.data)}
          onChange={(e) => {
            const file = e.target.files?.[0]
            e.target.value = ''
            if (!file) return
            upload.reset()
            warn('')
            set(undefined)
            if (
              !accept.split(',').some((ext) => file.name.toLowerCase().endsWith(ext)) ||
              !file.size ||
              file.size > limit * 1048576
            )
              return warn('Sai định dạng hoặc dung lượng tệp.')
            if (confirm('Tải lên ' + file.name + '? Chỉ sử dụng nội dung có quyền.')) upload.mutate(file)
          }}
        />
      </label>
      {kind === 'VIDEO' && settings.isError && (
        <Button type="button" onClick={() => settings.refetch()}>
          Tải lại giới hạn video
        </Button>
      )}
      {upload.isPending && (
        <div role="status">
          <progress value={percent} max={100} />{' '}
          {percent === 100 ? 'Máy chủ đang xử lý' : percent === undefined ? 'Đang gửi…' : percent + '%'}
        </div>
      )}
      {(error || upload.error) && <p role="alert">{error || message(upload.error)}</p>}
      {upload.data && <small role="status">Đã nhận tệp · {upload.data.id}</small>}
    </div>
  )
}
export function AssetField({
  kind,
  name,
  value,
  required = false,
}: {
  kind: string
  name: string
  value?: string
  required?: boolean
}) {
  const [id, set] = useState(value ?? '')
  const assets = useAll<Asset>('media')
  return (
    <div className="stack box">
      <Upload kind={kind} done={set} />
      <label>
        Chọn {kind}
        <select required={required} name={name} value={id} onChange={(e) => set(e.target.value)}>
          <option value="">Chưa gắn</option>
          {id && <option value={id}>{id}</option>}
          {assets.data
            ?.filter((a) => a.id !== id && a.kind === kind && a.state === 'READY')
            .map((a) => (
              <option key={a.id}>{a.id}</option>
            ))}
        </select>
      </label>
      {assets.isError && (
        <Button type="button" onClick={() => assets.refetch()}>
          Tải lại kho
        </Button>
      )}
      {id && !['TRAILER', 'SUBTITLE'].includes(kind) && <ImagePreview id={id} />}
    </div>
  )
}
function Jobs({ rows }: { rows: Job[] }) {
  const w = useWrite()
  return (
    <>
      {w.feedback}
      <Table
        heads={['Tập', 'Trạng thái', 'Tiến độ', 'Lần thử', 'Điều khiển']}
        rows={rows.map((j) => {
          const retry = ['CANCELLED', 'FAILED'].includes(j.state)
          const action = retry ? 'Thử lại' : 'Hủy xử lý'
          return [
            j.episodeId,
            j.state + ' ' + (j.errorCode ?? ''),
            j.progress + '%',
            j.attempts,
            retry || ['PENDING', 'PROCESSING'].includes(j.state) ? (
              <Button
                disabled={w.busy}
                onClick={() => w.run(action, '/admin/jobs/' + j.id + (retry ? '/retry' : '/cancel'))}
              >
                {action}
              </Button>
            ) : null,
          ]
        })}
      />
    </>
  )
}
function EpisodeSources({ id }: { id: string }) {
  const path = '/admin/episodes/' + id
  const query = useData<Details>(path + '/sources', true, true, 3000)
  const w = useWrite()
  const play = useMutation({
    mutationFn: () =>
      request<{ sources: { type: string; url: string }[] }>(
        '/episodes/' + id + '/playback?preview=true',
        'POST',
        undefined,
        true,
      ),
  })
  return (
    <section className="box stack">
      <h2>Nguồn phát và phụ đề</h2>
      <Upload kind="VIDEO" episode={id} />
      <Result query={query}>
        {(data) => (
          <>
            <Jobs rows={data.jobs} />
            <Table
              heads={['Nguồn', 'Trạng thái', 'Chiều cao', 'Bit/s']}
              rows={data.sources
                .filter((s) => !s.deletedAt)
                .map((s) => [s.type, s.state, s.height, s.bitrate])}
            />
            {data.sources.some((s) => s.type === 'MP4' && !s.deletedAt && s.state === 'READY') && (
              <Button disabled={play.isPending} onClick={() => play.mutate()}>
                Phát thử · {data.durationSeconds}s
              </Button>
            )}
            {play.error && <p role="alert">{message(play.error)}</p>}
            {play.data && (
              <video
                className="w-full"
                controls
                preload="metadata"
                src={play.data.sources.find((s) => s.type === 'MP4')?.url}
              />
            )}
            {data.subtitles.map((s) => (
              <div key={s.id} className="row">
                {s.label} ({s.language})
                <Button
                  disabled={w.busy}
                  onClick={() => w.run('Gỡ phụ đề', path + '/subtitles/' + s.id, 'DELETE')}
                >
                  Gỡ phụ đề
                </Button>
              </div>
            ))}
          </>
        )}
      </Result>
      <form
        className="stack"
        onSubmit={(e) => {
          e.preventDefault()
          w.run(
            'Gắn hoặc thay phụ đề',
            path + '/subtitles',
            'PUT',
            Object.fromEntries(new FormData(e.currentTarget)),
          )
        }}
      >
        <AssetField kind="SUBTITLE" name="assetId" required />
        <div className="row filters">
          <label>
            Ngôn ngữ
            <input name="language" required defaultValue="vi" pattern="[a-z]{2,3}(-[A-Z]{2})?" />
          </label>
          <label>
            Nhãn
            <input name="label" required maxLength={64} />
          </label>
          <Button disabled={w.busy}>Gắn phụ đề</Button>
        </div>
        {w.feedback}
      </form>
    </section>
  )
}
export function Media() {
  const [search, set] = useSearchParams()
  const id = search.get('episode') || ''
  const episodes = useAll<{ id: string; number: number; title: string; deletedAt: string }>('episodes')
  const [page, go] = useState(1),
    [jobs, next] = useState(1)
  const assets = useData<Page<Asset>>('/admin/media?page=' + page, true, true, 10000)
  const queue = useData<Page<Job>>('/admin/jobs?page=' + jobs, true, true, 4000)
  const w = useWrite()
  return (
    <>
      <Result query={episodes}>
        {(rows) => (
          <label>
            Chọn tập để tải video và phụ đề
            <select value={id} onChange={(e) => set({ episode: e.target.value })}>
              <option value="">Chọn tập…</option>
              {rows
                .filter((e) => !e.deletedAt)
                .map((e) => (
                  <option key={e.id} value={e.id}>
                    {e.title} · {e.number} · {e.id}
                  </option>
                ))}
            </select>
          </label>
        )}
      </Result>
      {/^[\w-]{1,36}$/.test(id) && <EpisodeSources key={id} id={id} />}
      <h2>Hàng đợi FFmpeg</h2>
      <Result query={queue}>
        {(data) => (
          <Pages data={data} go={next}>
            {(rows) => <Jobs rows={rows} />}
          </Pages>
        )}
      </Result>
      <h2>Tệp nội dung</h2>
      {w.feedback}
      <Result query={assets}>
        {(data) => (
          <Pages data={data} go={go}>
            {(rows) => (
              <Table
                heads={['Mã', 'Loại', 'Trạng thái', 'Byte', 'Liên kết', 'Thao tác']}
                rows={rows.map((a) => [
                  a.id,
                  a.kind,
                  a.state,
                  a.sizeBytes,
                  a.references,
                  <Button
                    disabled={w.busy || !!a.references}
                    onClick={() => w.run('Xóa tệp ' + a.id, '/admin/media/' + a.id, 'DELETE')}
                  >
                    Xóa tệp
                  </Button>,
                ])}
              />
            )}
          </Pages>
        )}
      </Result>
    </>
  )
}
