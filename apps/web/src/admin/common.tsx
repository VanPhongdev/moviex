import { useEffect, useState, type ReactNode } from 'react'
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
export function useDirty() {
  const [dirty, set] = useState(false)
  useEffect(() => {
    if (!dirty) return
    function unload(e: BeforeUnloadEvent) {
      e.preventDefault()
      e.returnValue = true
    }
    function click(e: MouseEvent) {
      if ((e.target as Element).closest('a') && !discard()) {
        e.preventDefault()
        e.stopPropagation()
      }
    }
    window.addEventListener('beforeunload', unload)
    document.addEventListener('click', click, true)
    return () => {
      window.removeEventListener('beforeunload', unload)
      document.removeEventListener('click', click, true)
    }
  }, [dirty])
  return {
    set,
    close: (fn: () => void) => {
      if (!dirty || discard()) {
        set(false)
        fn()
      }
    },
  }
}
const discard = () => confirm('Bỏ các thay đổi chưa lưu?')
export function useAll<T>(resource: string, enabled = true) {
  const path = '/admin/' + resource
  return useQuery({
    queryKey: [...scope(path, true), 'all'],
    enabled,
    queryFn: async ({ signal }) => {
      const rows: T[] = []
      for (let page = 1; ; page++) {
        const data = await request<Page<T>>(
          path + (path.includes('?') ? '&' : '?') + 'limit=100&page=' + page,
          'GET',
          undefined,
          true,
          signal,
        )
        rows.push(...data.items)
        if (page >= data.totalPages) return rows
      }
    },
  })
}
export function Table({ heads, rows }: { heads: string[]; rows: ReactNode[][] }) {
  return rows.length ? (
    <div className="gridScroll" tabIndex={0} aria-label={heads.join(', ')}>
      <table>
        <thead>
          <tr>
            {heads.map((h) => (
              <th key={h}>{h}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={i}>
              {r.map((col, j) => (
                <td key={j}>{col ?? '—'}</td>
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
export function Options({ values }: { values: string[] }) {
  return values.map((v) => <option key={v}>{v}</option>)
}
export function Choices<T extends { id: string }>({
  resource,
  label,
  filter = () => true,
  selected = [],
  multiple = false,
  required = false,
  name,
}: {
  resource: string
  label: (r: T) => string
  filter?: (r: T) => boolean
  selected?: string[]
  multiple?: boolean
  required?: boolean
  name: string
}) {
  const query = useAll<T>(resource)
  if (query.isError)
    return (
      <Button type="button" onClick={() => query.refetch()}>
        Tải lại lựa chọn
      </Button>
    )
  return (
    <Result query={query}>
      {(rows) => (
        <select
          name={name}
          required={required}
          multiple={multiple}
          defaultValue={multiple ? selected : (selected[0] ?? '')}
        >
          {!multiple && <option value="">Chọn…</option>}
          {rows.filter(filter).map((r) => (
            <option key={r.id} value={r.id}>
              {label(r)}
            </option>
          ))}
        </select>
      )}
    </Result>
  )
}
export { Button, Result }
