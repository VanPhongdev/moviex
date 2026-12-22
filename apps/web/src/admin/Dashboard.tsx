import { useState } from 'react'
import { Link } from 'react-router-dom'
import { BarChart, Bar, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { Users, UserPlus, Clapperboard, Film, Eye, Star, MessagesSquare, Flag } from 'lucide-react'
import { useData } from '../services/session'
import type { Page } from '../services/models'
import { Empty, Pager } from '../ui'
import { Result, Button, Table, date } from './common'
const stats = [
  ['totalUsers', 'Tài khoản', Users],
  ['totalMovies', 'Tổng phim', Clapperboard],
  ['episodes', 'Tập phim', Film],
  ['pendingReports', 'Báo cáo chờ', Flag],
  ['newUsers', 'Đăng ký mới', UserPlus],
  ['views', 'Lượt xem', Eye],
  ['ratings', 'Lượt đánh giá', Star],
  ['comments', 'Bình luận', MessagesSquare],
] as const
type Point = { bucket: string; count: number }
type Ranking = Page<{ id: string; title: string; count: number; average?: number }>
type Summary = Record<(typeof stats)[number][0], number> & {
  publishedMovies: number
  charts: { views: Point[]; registrations: Point[] }
  genres: { name: string; count: number }[]
  topViews: Ranking
  topRatings: Ranking
  recentAudit: { action: string; createdAt: string; targetType: string; result: string }[]
}
const day = (ms: number) => new Date(ms).toISOString().slice(0, 10)
const unit = 86400000
export function buckets(points: Point[], start: string, end: string, step: string) {
  const data = new Map(points.map((p) => [p.bucket, p.count]))
  const result = []
  const d = new Date(start)
  if (step === 'month') d.setUTCDate(1)
  if (step === 'week') d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7))
  while (+d < Date.parse(end)) {
    const key = day(+d)
    result.push({ name: key, count: data.get(key) ?? 0 })
    if (step === 'month') d.setUTCMonth(d.getUTCMonth() + 1)
    else d.setUTCDate(d.getUTCDate() + (step === 'week' ? 7 : 1))
  }
  return result
}
function Plot({
  title,
  data,
  color,
}: {
  title: string
  data: { name: string; count: number }[]
  color: string
}) {
  return (
    <section className="box">
      <h2>{title}</h2>
      <details>
        <summary>Xem số liệu</summary>
        <div className="gridScroll" role="region" tabIndex={0} aria-label={title}>
          <table>
            <caption>{title}</caption>
            <thead><tr><th scope="col">Thời gian</th><th scope="col">Số lượng</th></tr></thead>
            <tbody>{data.map(d => <tr key={d.name}><th scope="row">{d.name}</th><td className="number">{d.count}</td></tr>)}</tbody>
          </table>
        </div>
      </details>
      {data.some((d) => d.count) ? (
        <ResponsiveContainer width="100%" height={215}>
          <BarChart data={data}>
            <CartesianGrid vertical={false} stroke="#32333b" />
            <XAxis dataKey="name" fontSize={11} stroke="#b3b5c5" minTickGap={15} />
            <YAxis width={36} allowDecimals={false} stroke="#b3b5c5" />
            <Tooltip cursor={{ fill: '#ffffff12' }} contentStyle={{ background: '#16161c' }} />
            <Bar
              isAnimationActive={false}
              maxBarSize={42}
              radius={[4, 4, 0, 0]}
              dataKey="count"
              name={title}
              fill={color}
            />
          </BarChart>
        </ResponsiveContainer>
      ) : (
        <Empty>Chưa có dữ liệu</Empty>
      )}
    </section>
  )
}
export default function Dashboard() {
  const [{ from, to, granularity }, set] = useState({
    from: day(Date.now() - 29 * unit),
    to: day(Date.now() + unit),
    granularity: 'day',
  })
  const [page, go] = useState(1)
  const valid = Date.parse(to) > Date.parse(from) && Date.parse(to) - Date.parse(from) <= 366 * unit
  const query = useData<Summary>(
    '/admin/dashboard?from=' +
      from +
      'T00:00:00Z&to=' +
      to +
      'T00:00:00Z&granularity=' +
      granularity +
      '&limit=5&page=' +
      page,
    true,
    valid,
  )
  return (
    <>
      <div className="row filters">
        {['from', 'to'].map((key, i) => (
          <label key={key}>
            {i ? 'Đến trước (UTC)' : 'Từ ngày (UTC)'}
            <input
              type="date"
              value={i ? to : from}
              onChange={(e) => {
                go(1)
                set({ from, to, granularity, [key]: e.target.value })
              }}
            />
          </label>
        ))}
        <label>
          Chu kỳ
          <select value={granularity} onChange={(e) => set({ from, to, granularity: e.target.value })}>
            <option value="day">Ngày</option>
            <option value="week">Tuần</option>
            <option value="month">Tháng</option>
          </select>
        </label>
        <Button onClick={() => query.refetch()} disabled={!valid || query.isFetching}>
          Làm mới
        </Button>
      </div>
      {!valid ? (
        <p role="alert">Chọn khoảng từ 1 đến 366 ngày.</p>
      ) : (
        <Result query={query}>
          {(d) => (
            <>
              <div className="metrics">
                {stats.map(([key, label, Icon], i) => (
                  <div className="box" key={key}>
                    <div className="row justify-between">
                      {label}
                      <Icon size={18} />
                    </div>
                    <strong>{d[key].toLocaleString('vi-VN')}</strong>
                    <small>
                      {key === 'totalMovies'
                        ? d.publishedMovies + ' công khai'
                        : i < 4
                          ? 'Hiện tại'
                          : 'Trong kỳ'}
                    </small>
                  </div>
                ))}
              </div>
              <div className="duo">
                <Plot
                  title="Lượt xem"
                  color="#ff5965"
                  data={buckets(d.charts.views, from, to, granularity)}
                />
                <Plot
                  title="Đăng ký"
                  color="#68d9cf"
                  data={buckets(d.charts.registrations, from, to, granularity)}
                />
              </div>
              <Plot title="Phim công khai theo thể loại" color="#ac98ff" data={d.genres} />
              <div className="duo">
                {[d.topViews, d.topRatings].map((rank, i) => (
                  <section className="box" key={i}>
                    <h2>{i ? 'Điểm cao nhất' : 'Xem nhiều nhất'}</h2>
                    <Table
                      heads={['Phim', i ? 'Điểm TB · số phiếu' : 'Lượt xem']}
                      rows={rank.items.map((r) => [
                        <Link to={'/admin/movies/' + r.id}>{r.title}</Link>,
                        i ? r.average?.toFixed(2) + ' · ' + r.count : r.count,
                      ])}
                    />
                  </section>
                ))}
              </div>
              <Pager
                page={page}
                go={go}
                totalPages={Math.max(d.topViews.totalPages, d.topRatings.totalPages)}
              />
              <h2>Hoạt động gần đây</h2>
              <Table
                heads={['Thời gian', 'Thao tác', 'Đối tượng', 'Kết quả']}
                rows={d.recentAudit.map((a) => [date(a.createdAt), a.action, a.targetType, a.result])}
              />
            </>
          )}
        </Result>
      )}
    </>
  )
}
