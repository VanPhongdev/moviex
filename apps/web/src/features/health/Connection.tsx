import { useQuery } from '@tanstack/react-query'
import { RefreshCw } from 'lucide-react'
import { z } from 'zod'
import { get } from '../../services/api'

const health = z.object({ status: z.literal('ok') })

export function Connection() {
  const query = useQuery({
    queryKey: ['health'],
    queryFn: ({ signal }) => get('/health', health, signal),
    retry: false, networkMode: 'always', refetchInterval: 30000,
  })
  const busy = query.isFetching
  const label = query.isPaused ? 'Đang ngoại tuyến' : busy ? 'Đang kiểm tra kết nối…'
    : query.isError ? 'Không thể kết nối API' : 'Đã kết nối API'
  return (
    <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-sm">
      <span role="status" className="flex items-center gap-3">
        <span className={`size-2 rounded-full ${busy ? 'bg-amber-300' : query.isError ? 'bg-red-400' : 'bg-emerald-400'}`} />
        {label}
      </span>
      <button type="button" disabled={busy} onClick={() => void query.refetch()}
        className="flex min-h-11 items-center gap-2 rounded-full border border-white/30 bg-black/40 px-4 hover:bg-white/15 focus-visible:outline-2 disabled:opacity-60">
        <RefreshCw size={15} aria-hidden className={busy ? 'motion-safe:animate-spin' : ''} />
        {query.isError ? 'Thử lại' : 'Kiểm tra lại'}
      </button>
    </div>
  )
}
