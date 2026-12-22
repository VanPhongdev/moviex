import { useState } from 'react'
import type { Page } from '../services/models'
import { useData } from '../services/session'
import { Modal } from '../ui'
import {
  Button,
  Choices,
  Options,
  display,
  Pages,
  Result,
  Table,
  date,
  instant,
  useWrite,
  useDirty,
  type Write,
} from './common'
import { AssetField } from './Media'

type Row = {
  id: string
  email: string
  displayName: string
  role: string
  state: string
  verifiedAt: string
  lockedAt: string
  createdAt: string
  updatedAt: string
  movieId: string
  commentId: string
  userId: string
  body: string
  hiddenAt: string
  deletedAt: string
  score: number
  description: string
  type: string
  reporterId: string
  adminNote: string
  assigneeId: string
  title: string
  audience: string
  scheduledAt: string
  sentAt: string
  deliveredAt: string
  actorId: string
  action: string
  targetId: string
  targetType: string
  result: string
  before: unknown
  after: unknown
}
const columns: Record<string, string[]> = {
  users: ['Tài khoản', 'Vai trò', 'Trạng thái', 'Thao tác'],
  comments: ['Nội dung', 'Người dùng / phim', 'Hiển thị', 'Thao tác'],
  ratings: ['Điểm', 'Người dùng', 'Phim', 'Thao tác'],
  reports: ['Báo cáo', 'Mã đối tượng', 'Trạng thái', 'Phụ trách', 'Thao tác'],
  notifications: ['Thông báo', 'Đối tượng', 'Trạng thái', 'Lịch / Đã gửi', 'Thao tác'],
  'audit-logs': ['Thời điểm', 'Tác nhân', 'Thao tác', 'Đối tượng', 'Kết quả', 'Chi tiết'],
}
const filters: Record<string, [string, string, string[]?][]> = {
  users: [
    ['q', 'Tên hoặc email'],
    ['role', 'Vai trò', ['USER', 'ADMIN']],
    ['status', 'Trạng thái', ['ACTIVE', 'LOCKED', 'DEACTIVATED']],
  ],
  comments: [
    ['q', 'Nội dung'],
    ['userId', 'ID người dùng'],
    ['movieId', 'ID phim'],
    ['status', 'Hiển thị', ['visible', 'hidden', 'deleted']],
  ],
  ratings: [
    ['q', 'Tên phim'],
    ['userId', 'ID người dùng'],
    ['movieId', 'ID phim'],
    ['status', 'Trạng thái', ['active', 'deleted']],
  ],
  reports: [
    ['state', 'Trạng thái', ['PENDING', 'PROCESSING', 'RESOLVED', 'REJECTED']],
    ['type', 'Loại', ['PLAYBACK', 'SUBTITLE', 'METADATA', 'ABUSE', 'OTHER']],
    ['assigneeId', 'ID phụ trách'],
  ],
  notifications: [['state', 'Trạng thái', ['DRAFT', 'SCHEDULED', 'SENDING', 'FAILED', 'CANCELLED', 'SENT']]],
  'audit-logs': [
    ['actorId', 'ID tác nhân'],
    ['action', 'Thao tác'],
    ['targetType', 'Loại đối tượng'],
    ['targetId', 'ID đối tượng'],
    ['from', 'Từ (GMT+7)'],
    ['to', 'Đến trước (GMT+7)'],
  ],
}
function Deliveries({ id }: { id: string }) {
  const [page, go] = useState(1)
  const q = useData<Page<Row>>('/admin/notifications/' + id + '/deliveries?page=' + page, true, true, 4000)
  return (
    <Result query={q}>
      {(data) => (
        <Pages data={data} go={go}>
          {(rows) => (
            <Table
              heads={['Người dùng', 'Trạng thái', 'Đã nhận']}
              rows={rows.map((r) => [r.userId, display(r.state), date(r.deliveredAt)])}
            />
          )}
        </Pages>
      )}
    </Result>
  )
}
function Notice({ row, close }: { row?: Row; close: () => void }) {
  const w = useWrite()
  const [all, set] = useState(false)
  const [key] = useState(() => crypto.randomUUID())
  return (
    <Modal title="Soạn thông báo" close={close}>
      <form
        className="stack"
        onSubmit={(e) => {
          e.preventDefault()
          const f = new FormData(e.currentTarget)
          const draft = { title: f.get('title'), body: f.get('body') }
          if (row) w.run('Sửa bản nháp', '/admin/notifications/' + row.id, 'PATCH', draft, close)
          else
            w.run(
              all ? 'Tạo bản nháp cho tất cả tài khoản' : 'Tạo bản nháp cho người đã chọn',
              '/admin/notifications',
              'POST',
              { ...draft, key, userIds: all ? undefined : f.getAll('userIds') },
              close,
            )
        }}
      >
        <label>
          Tiêu đề
          <input required name="title" maxLength={150} defaultValue={row?.title} />
        </label>
        <label>
          Nội dung
          <textarea required name="body" maxLength={3000} defaultValue={row?.body} />
        </label>
        {!row && (
          <>
            <label className="row">
              <input type="checkbox" checked={all} onChange={(e) => set(e.target.checked)} />
              Tất cả tài khoản đủ điều kiện
            </label>
            {!all && (
              <label>
                Người nhận (tối đa 500)
                <Choices<Row>
                  name="userIds"
                  required
                  multiple
                  resource="users?status=ACTIVE"
                  label={(r) => r.email}
                  filter={(r) => !!r.verifiedAt}
                />
              </label>
            )}
          </>
        )}
        {w.feedback}
        <Button disabled={w.busy}>Lưu nháp</Button>
      </form>
    </Modal>
  )
}
function users(r: Row, w: Write, path: string) {
  const role = r.role === 'ADMIN' ? 'USER' : 'ADMIN'
  const state = (s: string, label: string) => (
    <Button
      disabled={w.busy}
      onClick={() => w.run(label + ' ' + r.email, path + '/state', 'PATCH', { state: s })}
    >
      {label}
    </Button>
  )
  return [
    <details>
      <summary>
        {r.displayName} · {r.email}
      </summary>
      {r.id}
      <p>Tạo {date(r.createdAt)}</p>
      <p>Xác minh {date(r.verifiedAt)}</p>
      <p>Khóa {date(r.lockedAt)}</p>
    </details>,
    display(r.role),
    display(r.state),
    <div className="row">
      {r.state === 'ACTIVE' ? state('LOCKED', 'Khóa') : state('ACTIVE', 'Kích hoạt')}
      {r.state !== 'DEACTIVATED' && state('DEACTIVATED', 'Vô hiệu hóa')}
      {r.state === 'ACTIVE' && r.verifiedAt && (
        <Button
          disabled={w.busy}
          onClick={() => w.run('Đổi ' + r.email + ' sang ' + display(role), path + '/role', 'PATCH', { role })}
        >
          Đổi sang {display(role)}
        </Button>
      )}
      <Button disabled={w.busy} onClick={() => w.run('Thu hồi mọi phiên của ' + r.email, path + '/revoke')}>
        Thu hồi phiên
      </Button>
    </div>,
  ]
}
export function Management({ resource }: { resource: string }) {
  const [page, go] = useState(1),
    [params, set] = useState(''),
    [target, tab] = useState('movie')
  const [draft, edit] = useState<Row | null | undefined>(),
    [history, show] = useState('')
  const w = useWrite()
  const base = '/admin/' + resource
  const reports = resource === 'reports',
    notices = resource === 'notifications'
  const query = useData<Page<Row>>(
    base + '?page=' + page + (reports ? '&target=' + target : '') + '&' + params,
    true,
    true,
    notices ? 5000 : undefined,
  )
  function row(r: Row) {
    const url = base + '/' + r.id
    if (resource === 'users') return users(r, w, url)
    if (resource === 'comments')
      return [
        r.body,
        <>
          {r.userId}
          <small>{r.movieId}</small>
        </>,
        r.deletedAt ? 'Đã xóa' : r.hiddenAt ? 'Đã ẩn' : 'Hiện',
        !r.deletedAt && (
          <div className="row">
            <Button
              disabled={w.busy}
              onClick={() => w.run('Thay đổi hiển thị', url, 'PATCH', { hidden: !r.hiddenAt })}
            >
              {r.hiddenAt ? 'Hiện lại' : 'Ẩn'}
            </Button>
            <Button disabled={w.busy} onClick={() => w.run('Xóa bình luận', url, 'DELETE')}>
              Xóa
            </Button>
          </div>
        ),
      ]
    if (resource === 'ratings')
      return [
        r.score,
        r.userId,
        r.movieId,
        r.deletedAt ? (
          'Đã gỡ'
        ) : (
          <form
            className="row"
            onSubmit={(e) => {
              e.preventDefault()
              w.run('Gỡ đánh giá', base + '/' + r.movieId + '/' + r.userId + '/remove', 'PATCH', {
                reason: new FormData(e.currentTarget).get('reason'),
              })
            }}
          >
            <select name="reason" aria-label="Lý do">
              <Options values={['SPAM', 'ABUSE', 'MANIPULATION']} />
            </select>
            <Button disabled={w.busy}>Gỡ điểm</Button>
          </form>
        ),
      ]
    if (reports)
      return [
        <>
          {r.description}
          <small>
            {display(r.type)} · {r.reporterId}
          </small>
        </>,
        r.commentId || r.movieId,
        display(r.state),
        <>
          {r.assigneeId || 'Chưa phân công'}
          <p>{r.adminNote}</p>
        </>,
        ['PENDING', 'PROCESSING'].includes(r.state) && (
          <form
            key={r.id}
            className="stack"
            onSubmit={(e) => {
              e.preventDefault()
              const f = new FormData(e.currentTarget)
              w.run('Cập nhật báo cáo', base + '/' + target + '/' + r.id, 'PATCH', {
                state: f.get('state'),
                adminNote: f.get('note') || undefined,
                assigneeId: f.get('assigned') || undefined,
              })
            }}
          >
            <label>
              Người xử lý
              <Choices<Row>
                resource="users?status=ACTIVE&role=ADMIN"
                name="assigned"
                selected={[r.assigneeId || '']}
                label={(a) => a.displayName + ' · ' + a.email}
              />
            </label>
            <label>
              Ghi chú nội bộ
              <textarea name="note" defaultValue={r.adminNote ?? ''} maxLength={2000} />
            </label>
            <select aria-label="Trạng thái mới" name="state">
              <Options
                values={r.state === 'PENDING' ? ['PROCESSING'] : ['PROCESSING', 'RESOLVED', 'REJECTED']}
              />
            </select>
            <Button disabled={w.busy}>Cập nhật báo cáo</Button>
          </form>
        ),
      ]
    if (notices)
      return [
        <details>
          <summary>{r.title}</summary>
          {r.body}
        </details>,
        display(r.audience),
        display(r.state),
        <>
          {date(r.scheduledAt)}
          <small>{date(r.sentAt)}</small>
        </>,
        <div className="row">
          {r.state === 'DRAFT' && (
            <>
              <Button onClick={() => edit(r)}>Sửa</Button>
              <form
                key={r.id}
                onSubmit={(e) => {
                  e.preventDefault()
                  w.run('Lên lịch gửi cho ' + display(r.audience), url + '/schedule', 'POST', {
                    scheduledAt: instant(String(new FormData(e.currentTarget).get('time'))),
                  })
                }}
              >
                <label>
                  Thời điểm (GMT+7)
                  <input name="time" type="datetime-local" step="1" required />
                </label>
                <Button disabled={w.busy}>Lên lịch</Button>
              </form>
            </>
          )}
          {['DRAFT', 'FAILED'].includes(r.state) && (
            <Button
              disabled={w.busy}
              onClick={() =>
                w.run('Gửi ngay cho ' + display(r.audience), url + (r.state === 'FAILED' ? '/retry' : '/send'))
              }
            >
              {r.state === 'FAILED' ? 'Thử lại' : 'Gửi ngay'}
            </Button>
          )}
          {['DRAFT', 'SCHEDULED', 'FAILED'].includes(r.state) && (
            <Button disabled={w.busy} onClick={() => w.run('Hủy thông báo', url + '/cancel')}>
              Hủy
            </Button>
          )}
          <Button onClick={() => show(r.id)}>Lịch sử giao</Button>
        </div>,
      ]
    return [
      date(r.createdAt),
      r.actorId || 'Hệ thống',
      r.action,
      r.targetType + ' · ' + r.targetId,
      display(r.result),
      <details>
        <summary>Xem</summary>
        <pre>{JSON.stringify({ before: r.before, after: r.after }, null, 2)}</pre>
      </details>,
    ]
  }
  return (
    <>
      {reports && (
        <div className="row">
          {['movie', 'comment'].map((t) => (
            <Button
              key={t}
              className={target === t ? 'primary' : ''}
              aria-pressed={target === t}
              onClick={() => {
                go(1)
                tab(t)
              }}
            >
              {t === 'movie' ? 'Phim' : 'Bình luận'}
            </Button>
          ))}
        </div>
      )}
      <form
        className="row filters"
        onSubmit={(e) => {
          e.preventDefault()
          const p = new URLSearchParams()
          for (const [k, v] of new FormData(e.currentTarget))
            if (String(v).trim()) p.set(k, ['from', 'to'].includes(k) ? instant(String(v)) : String(v).trim())
          go(1)
          set(p.toString())
        }}
      >
        {filters[resource].map(([k, label, options]) => (
          <label key={k}>
            {label}
            {options ? (
              <select name={k}>
                <option value="">Tất cả</option>
                <Options values={options} />
              </select>
            ) : (
              <input
                type={['from', 'to'].includes(k) ? 'datetime-local' : 'search'}
                maxLength={100}
                name={k}
              />
            )}
          </label>
        ))}
        <Button>Lọc</Button>
        {notices && (
          <Button className="primary" type="button" onClick={() => edit(null)}>
            Soạn thông báo
          </Button>
        )}
      </form>
      {draft !== undefined && <Notice row={draft ?? undefined} close={() => edit(undefined)} />}
      {history && (
        <Modal title="Lịch sử giao" close={() => show('')}>
          <Deliveries id={history} />
        </Modal>
      )}
      {w.feedback}
      <Result query={query}>
        {(data) => (
          <Pages data={data} go={go}>
            {(rows) => <Table heads={columns[resource]} rows={rows.map(row)} />}
          </Pages>
        )}
      </Result>
    </>
  )
}
type Config = {
  SITE_NAME: string
  CONTACT_EMAIL?: string
  PRIVACY?: string
  TERMS?: string
  COMMENTS_ENABLED: boolean
  MAINTENANCE: boolean
  LOGO?: string
  FAVICON?: string
  VIDEO: { maxUploadMiB: number; maxDurationSeconds: number; autoplayNext: boolean }
}
export function SettingsForm() {
  const path = '/admin/settings'
  const q = useData<Config>(path, true)
  const w = useWrite(),
    dirty = useDirty()
  return (
    <Result query={q}>
      {(s) => (
        <form
          className="stack box"
          ref={dirty.ref}
          onChange={dirty.refresh}
          onSubmit={(e) => {
            e.preventDefault()
            const f = new FormData(e.currentTarget)
            w.run(
              'Áp dụng cấu hình toàn website',
              path,
              'PATCH',
              {
                SITE_NAME: f.get('site'),
                CONTACT_EMAIL: f.get('email') || undefined,
                TERMS: f.get('terms') || undefined,
                PRIVACY: f.get('privacy') || undefined,
                LOGO: f.get('LOGO') || null,
                FAVICON: f.get('FAVICON') || null,
                MAINTENANCE: f.has('maintenance'),
                COMMENTS_ENABLED: f.has('comments'),
                VIDEO: {
                  maxUploadMiB: Number(f.get('size')),
                  maxDurationSeconds: Number(f.get('duration')),
                  autoplayNext: f.has('auto'),
                },
              },
              () => dirty.saved(),
            )
          }}
        >
          {dirty.pending && <span role="status">Chưa lưu</span>}
          <div className="duo">
            <label>
              Tên website
              <input name="site" required maxLength={100} defaultValue={s.SITE_NAME} />
            </label>
            <label>
              Email liên hệ
              <input name="email" type="email" required={!!s.CONTACT_EMAIL} defaultValue={s.CONTACT_EMAIL} />
            </label>
            <AssetField kind="LOGO" name="LOGO" value={s.LOGO} />
            <AssetField kind="FAVICON" name="FAVICON" value={s.FAVICON} />
            <label>
              Điều khoản
              <textarea name="terms" required={!!s.TERMS} maxLength={20000} defaultValue={s.TERMS} />
            </label>
            <label>
              Quyền riêng tư
              <textarea name="privacy" required={!!s.PRIVACY} maxLength={20000} defaultValue={s.PRIVACY} />
            </label>
            <label>
              Video tối đa (MiB)
              <input
                name="size"
                required
                type="number"
                min={1}
                max={1024}
                defaultValue={s.VIDEO.maxUploadMiB}
              />
            </label>
            <label>
              Thời lượng tối đa (giây)
              <input
                name="duration"
                required
                type="number"
                min={1}
                max={10800}
                defaultValue={s.VIDEO.maxDurationSeconds}
              />
            </label>
          </div>
          <label className="row">
            <input type="checkbox" name="auto" defaultChecked={s.VIDEO.autoplayNext} />
            Tự phát tập kế tiếp
          </label>
          <label className="row">
            <input type="checkbox" name="comments" defaultChecked={s.COMMENTS_ENABLED} />
            Cho phép bình luận
          </label>
          <label className="row">
            <input type="checkbox" name="maintenance" defaultChecked={s.MAINTENANCE} />
            Bảo trì website
          </label>
          {w.feedback}
          <Button className="primary" disabled={w.busy}>
            Lưu cấu hình
          </Button>
        </form>
      )}
    </Result>
  )
}
