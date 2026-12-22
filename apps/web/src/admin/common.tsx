import { useBlocker } from 'react-router-dom'
import { useEffect, useRef, useCallback, useState, type ReactNode } from 'react'
import { useQuery, useMutation } from '@tanstack/react-query'
import { ApiError, invalidate, message, request, scope, toast } from '../services/session'
import type { Page } from '../services/models'
import { Button, Empty, Pager, Result } from '../ui'

export const date = (v?: string | null) =>
  v ? new Date(v).toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' }) : '—'
export const local = (v?: string) =>
  v ? new Date(Date.parse(v) + 7 * 3600000).toISOString().slice(0, 19) : ''
export const instant = (v: string) => new Date(v + '+07:00').toISOString()
export function useWrite() {
  const mutation = useMutation({
    mutationFn: ({ url, method, body }: { url: string; method: string; body?: unknown }) =>
      request<{ id: string }>(url, method, body, true),
    onSuccess: () => {
      toast('Đã cập nhật')
      void invalidate('/')
    },
  })
  const error = mutation.error
  const warning =
    error instanceof ApiError && error.status === 409
      ? mutation.variables?.url.startsWith('/admin/users')
        ? 'Không thể chuyển trạng thái. Cần giữ ít nhất một quản trị viên hoạt động đã xác minh.'
        : 'Xung đột dữ liệu. Kiểm tra trùng lặp, liên kết đang dùng hoặc trạng thái nguồn phát.'
      : message(error)
  return {
    busy: mutation.isPending,
    feedback: mutation.isPending ? (
      <span role="status">Đang lưu…</span>
    ) : error ? (
      <p role="alert">{warning}</p>
    ) : null,
    run: (
      label: string,
      url: string,
      method = 'POST',
      body?: unknown,
      done?: (r: { id: string }) => void,
    ) => {
      if (!mutation.isPending && window.confirm(label + '?'))
        mutation.mutate({ url, method, body }, { onSuccess: done })
    },
  }
}
export type Write = ReturnType<typeof useWrite>
function snapshot(form: HTMLFormElement) {
  const data = new FormData(form)
  // Option order can change when a selector fetches another page. Credit order is significant.
  for (const name of ['genreIds', 'countryIds']) {
    const values = data.getAll(name).map(String).sort()
    data.delete(name)
    for (const value of values) data.append(name, value)
  }
  return JSON.stringify([...data].filter(([, value]) => typeof value === 'string'))
}

export function useDirty() {
  const form = useRef<HTMLFormElement | null>(null)
  const baseline = useRef('')
  const ref = useCallback((node: HTMLFormElement | null) => {
    form.current = node
    if (node) baseline.current = snapshot(node)
  }, [])
  const changed = useCallback(() => !!form.current && snapshot(form.current) !== baseline.current, [])
  const [pending, mark] = useState(false)
  const blocker = useBlocker(changed)
  useEffect(() => {
    if (blocker.state === 'blocked') {
      if (discard()) blocker.proceed()
      else blocker.reset()
    }
  }, [blocker])
  useEffect(() => {
    function unload(e: BeforeUnloadEvent) {
      if (!changed()) return
      e.preventDefault()
      e.returnValue = true
    }
    window.addEventListener('beforeunload', unload)
    return () => window.removeEventListener('beforeunload', unload)
  }, [changed])
  function saved() {
    if (form.current) baseline.current = snapshot(form.current)
    mark(false)
  }
  return {
    ref, saved, pending, refresh: () => mark(changed()),
    close: (fn: () => void) => {
      if (!changed() || discard()) {
        saved()
        fn()
      }
    },
  }
}
const discard = () => confirm('Bỏ các thay đổi chưa lưu?')

export function usePage<T>(resource: string, search: string, page: number, limit = 20) {
  const [q, set] = useState('')
  useEffect(() => {
    const timer = setTimeout(() => set(search.trim()), 250)
    return () => clearTimeout(timer)
  }, [search])
  const path = '/admin/' + resource + (resource.includes('?') ? '&' : '?') +
    new URLSearchParams({ page: String(page), limit: String(limit), ...(q && { q }) })
  return useQuery({
    queryKey: scope(path, true),
    queryFn: ({ signal }) => request<Page<T>>(path, 'GET', undefined, true, signal),
  })
}

export function Table({ heads, rows }: { heads: string[]; rows: ReactNode[][] }) {
  return rows.length ? (
    <div className="gridScroll" role="region" tabIndex={0} aria-label={heads.join(', ')}>
      <table>
        <caption className="sr-only">{heads.join(', ')}</caption>
        <thead>
          <tr>
            {heads.map((h) => (
              <th scope="col" key={h}>{h}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={i}>
              {r.map((col, j) => (
                <td className={typeof col === 'number' ? 'number' : undefined} key={j}>{col ?? '—'}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  ) : (
    <Empty />
  )
}
export function Pages<T>({
  data,
  go,
  children,
}: {
  data: Page<T>
  go: (n: number) => void
  children: (items: T[]) => ReactNode
}) {
  return (
    <>
      {children(data.items)}
      <div className="row justify-between">
        <small>
          {data.total} kết quả · Trang {data.page}
        </small>
        <Pager {...data} go={go} />
      </div>
    </>
  )
}
const labels: Record<string, string> = {
  SPAM: 'Thư rác', ABUSE: 'Lạm dụng', MANIPULATION: 'Thao túng',
  MOVIE: 'Phim lẻ', TV_SERIES: 'Phim bộ', PUBLISHED: 'Đã xuất bản', DRAFT: 'Bản nháp',
  UPCOMING: 'Sắp chiếu', ONGOING: 'Đang chiếu', COMPLETED: 'Hoàn thành',
  ACTOR: 'Diễn viên', DIRECTOR: 'Đạo diễn', PRODUCER: 'Nhà sản xuất', WRITER: 'Biên kịch', CREW: 'Ê-kíp',
  ADMIN: 'Quản trị viên', USER: 'Người dùng', ACTIVE: 'Hoạt động', LOCKED: 'Đã khóa', DEACTIVATED: 'Đã vô hiệu hóa',
  PENDING: 'Đang chờ', PROCESSING: 'Đang xử lý', RESOLVED: 'Đã giải quyết', REJECTED: 'Từ chối',
  SENT: 'Đã gửi', DELIVERED: 'Đã nhận', SCHEDULED: 'Đã lên lịch', FAILED: 'Thất bại', CANCELLED: 'Đã hủy',
  ALL: 'Tất cả', SELECTED: 'Đã chọn', VIDEO: 'Video', SUBTITLE: 'Phụ đề', METADATA: 'Thông tin phim',
  VIOLATION: 'Vi phạm', SUCCESS: 'Thành công', FAILURE: 'Thất bại',
}
export const display = (value: string) => Object.hasOwn(labels, value) ? labels[value] : value

export function Options({ values }: { values: string[] }) {
  return values.map((v) => <option key={v} value={v}>{display(v)}</option>)
}
export function Choices<T extends { id: string }>({
  resource,
  onSelect,
  label,
  filter = () => true,
  selected = [],
  multiple = false,
  required = false,
  name,
}: {
  resource: string
  onSelect?: (id: string) => void
  label: (r: T) => string
  filter?: (r: T) => boolean
  selected?: string[]
  multiple?: boolean
  required?: boolean
  name: string
}) {
  const [q, find] = useState('')
  const [page, go] = useState(1)
  const [ids, set] = useState(() => selected.filter(Boolean))
  const query = usePage<T>(resource, q, page)
  const rows = (query.data?.items ?? []).filter(filter)
  const missing = ids.filter(id => !rows.some(r => r.id === id))
  const base = resource.split('?')[0]
  const users = base === 'users'
  const hydrate = users ? '/admin/users/' + missing[0] : '/admin/' + base + '?limit=50&ids=' + missing.join(',')
  const pinned = useQuery({
    queryKey: scope(hydrate, true),
    enabled: !!missing.length && !!query.data && base !== 'media' && (!users || !multiple),
    queryFn: async ({ signal }) => {
      const data = await request<T | Page<T>>(hydrate, 'GET', undefined, true, signal)
      return 'items' in data ? data.items : [data]
    },
  })
  return (
    <>
      <select name={name} required={required} multiple={multiple} value={multiple ? ids : (ids[0] ?? '')}
        onChange={e => {
          const values = Array.from(e.currentTarget.selectedOptions, o => o.value).filter(Boolean)
          set(values)
          onSelect?.(values[0] ?? '')
        }}>
        {!multiple && <option value="">Chọn…</option>}
        {missing.map(id => {
          const item = pinned.data?.find(r => r.id === id)
          return <option key={id} value={id}>{item ? label(item) : id}</option>
        })}
        {rows.map(r => <option key={r.id} value={r.id}>{label(r)}</option>)}
      </select>
      {(q || page > 1 || (query.data?.totalPages ?? 0) > 1) && (
        <div className="row">
          <input type="search" aria-label={'Tìm ' + name} maxLength={100} value={q}
            onChange={e => { find(e.target.value); go(1) }} />
          <button type="button" disabled={page <= 1} onClick={() => go(page - 1)}>Trước</button>
          <button type="button" disabled={page >= (query.data?.totalPages ?? 0)} onClick={() => go(page + 1)}>Sau</button>
        </div>
      )}
      {query.isError && <Button type="button" onClick={() => query.refetch()}>Tải lại lựa chọn</Button>}
    </>
  )
}
export { Button, Result }
