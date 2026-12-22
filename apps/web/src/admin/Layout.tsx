import { lazy, Suspense, useEffect, useState } from 'react'
import { Link, NavLink, Navigate, Route, Routes, useLocation } from 'react-router-dom'
import {
  LayoutDashboard,
  Clapperboard,
  Layers,
  Film,
  FolderOpen,
  Tags,
  Globe,
  Users,
  UserRound,
  MessagesSquare,
  Star,
  Flag,
  GalleryHorizontal,
  Bell,
  Settings,
  History,
  PanelLeft,
  ArrowUpRight,
} from 'lucide-react'
import { signIn, useData, useSession } from '../services/session'
import { me, type Profile } from '../services/models'
import { Button, Empty, Result, Skeleton } from '../ui'
import { Catalog, MovieEditor } from './Catalog'
import { Media } from './Media'
import { Management, SettingsForm } from './Management'
import './admin.css'
const Dashboard = lazy(() => import('./Dashboard'))
const menus = [
  ['', 'Tổng quan', LayoutDashboard],
  ['movies', 'Phim', Clapperboard],
  ['seasons', 'Mùa phim', Layers],
  ['episodes', 'Tập phim', Film],
  ['media', 'Kho media', FolderOpen],
  ['genres', 'Thể loại', Tags],
  ['countries', 'Quốc gia', Globe],
  ['people', 'Nghệ sĩ', Users],
  ['banners', 'Banner', GalleryHorizontal],
  ['users', 'Tài khoản', UserRound],
  ['comments', 'Bình luận', MessagesSquare],
  ['ratings', 'Đánh giá', Star],
  ['reports', 'Báo cáo', Flag],
  ['notifications', 'Thông báo', Bell],
  ['settings', 'Cài đặt', Settings],
  ['audit-logs', 'Nhật ký', History],
] as const
function Portrait({ profile }: { profile: Profile }) {
  const avatar = useData<Blob>(me + '/avatar', true, profile.avatar?.startsWith('/api/') === true)
  const [src, set] = useState('')
  useEffect(() => {
    if (!avatar.data) return
    const url = URL.createObjectURL(avatar.data)
    set(url)
    return () => URL.revokeObjectURL(url)
  }, [avatar.data])
  const picture = profile.avatar?.startsWith('data:') ? profile.avatar : profile.avatar && src
  return picture ? (
    <img className="initial object-cover" alt="Ảnh đại diện" src={picture} />
  ) : (
    <b className="initial">{profile.displayName[0]}</b>
  )
}
export default function Layout() {
  const { user } = useSession()
  const profile = useData<Profile>(me, true, !!user, 30000)
  const [compact, set] = useState(false)
  const { pathname } = useLocation()
  const [mobile, setMobile] = useState(() => matchMedia('(max-width: 1023px)').matches)
  useEffect(() => {
    const screen = matchMedia('(max-width: 1023px)')
    const sync = () => {
      setMobile(screen.matches)
      set(false)
    }
    screen.addEventListener('change', sync)
    return () => screen.removeEventListener('change', sync)
  }, [])
  useEffect(() => {
    if (!mobile || !compact) return
    const toggle = document.getElementById('adminToggle')
    document.querySelector<HTMLElement>('#adminNav a.active')?.focus()
    return () => toggle?.focus()
  }, [mobile, compact])
  const title = menus.find(([key]) => key === (pathname.split('/')[2] || ''))?.[1]
  if (!user) return <Navigate to={signIn()} replace />
  return (
    <Result query={profile}>
      {(p) =>
        p.role !== 'ADMIN' ? (
          <Empty>
            403 · Chỉ dành cho quản trị viên. <Link to="/">Về MovieX</Link>
          </Empty>
        ) : (
          <div
            className={'admin ' + (compact ? 'fold' : '')}
            onKeyDown={(e) => {
              if (e.key === 'Escape') set(false)
            }}
          >
            <aside id="adminNav">
              <Link className="brand" to="/admin" onClick={() => mobile && set(false)}>
                M<span>OVIE</span>X
              </Link>
              {menus.map(([key, label, Icon], i) => (
                <div key={key}>
                  {[1, 9, 14].includes(i) && <hr />}
                  <NavLink
                    end={!key}
                    title={label}
                    aria-label={label}
                    to={'/admin' + (key ? '/' + key : '')}
                    onClick={() => {
                      if (mobile) set(false)
                    }}
                  >
                    <Icon size={18} />
                    <span>{label}</span>
                  </NavLink>
                </div>
              ))}
              <hr />
              <Link to="/" aria-label="Về website">
                <ArrowUpRight size={18} />
                <span>Về website</span>
              </Link>
            </aside>
            {compact && <button className="veil" aria-label="Đóng menu" onClick={() => set(false)} />}
            <div className="adminBody" inert={mobile && compact}>
              <div className="bar row">
                <Button
                  id="adminToggle"
                  aria-label="Menu quản trị"
                  aria-controls="adminNav"
                  aria-expanded={mobile ? compact : !compact}
                  onClick={() => set(!compact)}
                >
                  <PanelLeft size={18} />
                </Button>
                <Link to="/admin">Quản trị</Link> / {title}
                <Link to="/profile" aria-label="Hồ sơ quản trị" className="ml-auto row">
                  <Portrait profile={p} />
                  <span>
                    {p.displayName}
                    <small>ADMIN</small>
                  </span>
                </Link>
              </div>
              <div tabIndex={-1} className="workspace stack" key={pathname}>
                <h1>{title || (pathname === '/admin' ? 'Tổng quan' : 'Quản trị')}</h1>
                <Suspense fallback={<Skeleton />}>
                  <Routes>
                    <Route path="/admin" element={<Dashboard />} />
                    <Route path="/admin/movies/:id" element={<MovieEditor />} />
                    {menus.slice(1).map(([key, label], i) => (
                      <Route
                        key={key}
                        path={'/admin/' + key}
                        element={
                          key === 'media' ? (
                            <Media />
                          ) : key === 'settings' ? (
                            <SettingsForm />
                          ) : i < 8 ? (
                            <Catalog resource={key} label={label} />
                          ) : (
                            <Management resource={key} />
                          )
                        }
                      />
                    ))}
                    <Route path="*" element={<Empty>404 · Không tìm thấy trang <Link to="/admin">Về tổng quan</Link></Empty>} />
                  </Routes>
                </Suspense>
              </div>
            </div>
          </div>
        )
      }
    </Result>
  )
}
