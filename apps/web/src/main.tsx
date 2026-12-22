import { DocumentHead } from './DocumentHead'
import { useRef } from 'react'
import { Navigation } from './Navigation'
import { Component, lazy, Suspense, useEffect, useState, type ReactNode } from 'react'
import { createRoot } from 'react-dom/client'
import { createBrowserRouter, RouterProvider, Link, NavLink, Navigate, Route, Routes, useLocation } from 'react-router-dom'
import { QueryClientProvider } from '@tanstack/react-query'
import { MotionConfig } from 'framer-motion'
import {
  Bell,
  Bookmark,
  ChevronDown,
  Compass,
  History as Clock,
  House,
  Menu,
  Search,
  User,
} from 'lucide-react'
import { Connection } from './features/health/Connection'
import { MailAction } from './features/auth/MailAction'
import { Browse, countriesUrl, genresUrl, Home } from './features/catalog'
import { Movie } from './features/detail'
import { bootstrap, cache, signIn, useData, useSession, useToast } from './services/session'
import { art, me, type Label, type Page, type Settings } from './services/models'
import { Button, Empty, Modal, Result, Skeleton } from './ui'
import './theme.css'

const Auth = lazy(() => import('./features/account').then((m) => ({ default: m.Auth })))
const Account = lazy(() => import('./features/account').then((m) => ({ default: m.Account })))
const Notifications = lazy(() => import('./features/account').then((m) => ({ default: m.Notifications })))
const History = lazy(() => import('./features/account').then((m) => ({ default: m.History })))
const Player = lazy(() => import('./features/player'))
const Admin = lazy(() => import('./admin/Layout'))
class Boundary extends Component<{ children: ReactNode }> {
  state = { failed: false }
  static getDerivedStateFromError() {
    return { failed: true }
  }
  render() {
    return this.state.failed ? (
      <Empty>
        Không thể hiển thị trang. <a href="/">Về trang chủ</a>
      </Empty>
    ) : (
      this.props.children
    )
  }
}
function Guard({ children }: { children: ReactNode }) {
  return useSession((s) => s.user) ? children : <Navigate replace to={signIn()} />
}
const nav = [
  ['/', 'Trang chủ'],
  ['/movies', 'Phim lẻ'],
  ['/series', 'Phim bộ'],
]
function Header({ settings }: { settings?: Settings }) {
  const { user } = useSession()
  const [solid, set] = useState(window.scrollY > 30)
  const [menu, open] = useState('')
  const { pathname, search } = useLocation()
  const count = useData<{ unread: number }>(me + '/notifications/unread-count', true, true, 45000)
  const countries = useData<Page<Label>>(countriesUrl)
  const genres = useData<Page<Label>>(genresUrl)
  useEffect(() => {
    const scroll = () => set(window.scrollY > 30)
    window.addEventListener('scroll', scroll)
    return () => window.removeEventListener('scroll', scroll)
  }, [])
  useEffect(() => {
    open('')

  }, [pathname, search])
  useEffect(() => {
    const mq = matchMedia('(max-width: 1023px)')
    const close = () => open('')
    mq.addEventListener('change',close)
    return () => mq.removeEventListener('change',close)
  }, [])
  const links = nav.map(([path, label]) => (
    <NavLink key={path} to={path}>
      {label}
    </NavLink>
  ))
  const pick = (title: string) => (
    <button onClick={() => open(title)}>
      {title}
      <ChevronDown size={15} />
    </button>
  )
  const top = <Link to="/browse?feed=trending">Top phim</Link>
  const list = (
    <NavLink to="/my-list" aria-label="Danh sách của tôi" title="Danh sách của tôi">
      <Bookmark />
    </NavLink>
  )
  const profile = (
    <NavLink to="/profile" aria-label="Hồ sơ">
      <User />
    </NavLink>
  )
  const find = (
    <NavLink aria-label="Tìm kiếm" to="/search">
      <Search />
    </NavLink>
  )
  const alerts = (
    <NavLink aria-label="Thông báo" to="/notifications" className="relative">
      <Bell />
      {!!count.data?.unread && <b className="counter">{count.data.unread}</b>}
    </NavLink>
  )
  return (
    <>
      <header className={solid || pathname !== '/' ? 'solid' : ''}>
        <Link className="logo" to="/">
          {settings?.LOGO ? (
            <img src={art(settings.LOGO)} alt={settings.SITE_NAME} />
          ) : (
            <>
              MOVIE<span>X</span>
            </>
          )}
        </Link>
        <nav aria-label="Điều hướng chính">
          {links}
          <NavLink to="/browse">Khám phá</NavLink>
          {pick('Thể loại')}
          {pick('Quốc gia')}
          {top}
        </nav>
        <div className="tools">
          {find}
          {!user && list}
          {user && (
            <>
              {list}
              {alerts}
              <NavLink to="/history" title="Lịch sử" aria-label="Lịch sử">
                <Clock />
              </NavLink>
              {profile}
            </>
          )}
          {!user && (
            <Link className="btn signIn" to="/login">
              Đăng nhập
            </Link>
          )}
          <button aria-label="Menu" className="menu" onClick={() => open('Menu')}>
            <Menu />
          </button>
        </div>
      </header>
      <div className="bottom" role="navigation" aria-label="Điều hướng nhanh">
        <NavLink to="/" aria-label="Trang chủ">
          <House />
        </NavLink>
        <NavLink to="/browse" aria-label="Khám phá">
          <Compass />
        </NavLink>
        {find}
        {list}
        {user ? (
          profile
        ) : (
          <Link aria-label="Đăng nhập" to="/login">
            <User />
          </Link>
        )}
      </div>
      {menu && (
        <Modal title={menu} close={() => open('')}>
          {menu === 'Menu' ? (
            <div
              className="stack menuList"
              onClick={(e) => {
                if ((e.target as Element).closest('a')) open('')
              }}
            >
              {links}
              {pick('Thể loại')}
              {pick('Quốc gia')}
              {top}
              <Link to="/history">Lịch sử</Link>
              <Link to="/notifications">Thông báo</Link>
            </div>
          ) : (
            <Result query={menu === 'Thể loại' ? genres : countries}>
              {(data) => (
                <div className="row">
                  {data.items.map((item) => (
                    <Link
                      className="btn"
                      onClick={() => open('')}
                      key={item.id}
                      to={'/browse?' + (menu === 'Thể loại' ? 'genre' : 'country') + '=' + item.slug}
                    >
                      {item.name}
                    </Link>
                  ))}
                </div>
              )}
            </Result>
          )}
        </Modal>
      )}
    </>
  )
}
function Shell() {
  return <>
    <a className="skip" href="#content" onClick={event => {
      event.preventDefault()
      const main = document.querySelector<HTMLElement>('.workspace') ?? document.getElementById('content')
      main?.focus({preventScroll:true})
      main?.scrollIntoView({block:'start'})
    }}>Bỏ qua điều hướng</a>
    <Navigation />
    <DocumentHead />
    <App />
  </>
}
function Content({children}: {children: ReactNode}) {
  return <main id="content" tabIndex={-1}>{children}</main>
}
function App() {
  const { ready, error, epoch, user } = useSession()
  const viewer = useRef<string|undefined>(undefined)
  const { pathname } = useLocation()
  useEffect(()=>{
    if(!pathname.startsWith('/watch/'))viewer.current=undefined
    else if(user)viewer.current=user.id
  },[pathname,user])
  const settings = useData<Settings>('/settings/public', false, true, 60000)
  const notice = useToast((s) => s.message)
  useEffect(() => {
    const favicon = document.querySelector<HTMLLinkElement>('link[rel=icon]')
    if (favicon) favicon.href = settings.data?.FAVICON ? art(settings.data.FAVICON) : '/moviex.svg'
  }, [settings.data])
  useEffect(() => {
    if (!error) return
    const reconnect = () => { void bootstrap() }
    window.addEventListener('online', reconnect)
    return () => window.removeEventListener('online', reconnect)
  }, [error])
  if (pathname === '/health')
    return (
      <Content><div className="wrap page">
        <Link to="/">MovieX</Link>
        <h1>Trạng thái kết nối</h1><Connection />
      </div></Content>
    )
  if (error)
    return (
      <Content><Empty>
        Không khôi phục được phiên. <Button onClick={bootstrap}>Thử lại</Button>
      </Empty></Content>
    )
  if (!ready) return <Content><Skeleton /></Content>
  if (/^\/admin(?:\/|$)/.test(pathname))
    return (
      <Content><Boundary key={epoch}>
        <Suspense fallback={<Skeleton />}>
          <Admin />
        </Suspense>
        <div role="status" className={notice ? 'toast' : ''}>{notice}</div>
      </Boundary></Content>
    )
  const watch = pathname.startsWith('/watch/')
  if(watch && viewer.current && viewer.current!==user?.id)return <Navigate replace to={signIn()}/>
  const maintenance =
    settings.data?.MAINTENANCE && /^\/(?:$|movies|movie\/|watch\/|series|search|browse)/.test(pathname)
  return (
    <>
      {!watch && <Header settings={settings.data} />}
      <Content>
      <Boundary key={(watch ? 'watch' : pathname) + epoch}>
        {maintenance ? (
          <Empty>
            <h1>MovieX đang bảo trì.</h1> <Button onClick={() => settings.refetch()}>Kiểm tra lại</Button>
          </Empty>
        ) : (
          <Suspense fallback={<Skeleton />}>
            <Routes>
              <Route path="/" element={<Home />} />
              {['/browse', '/search', '/movies', '/series'].map((path) => (
                <Route key={path} path={path} element={<Browse />} />
              ))}
              <Route path="/movie/:slug" element={<Movie />} />
              {['/login', '/register', '/resend-verification', '/forgot-password'].map((path) => (
                <Route key={path} path={path} element={<Auth />} />
              ))}
              <Route path="/verify-email" element={<MailAction action="verify-email" />} />
              <Route path="/reset-password" element={<MailAction action="reset-password" />} />
              <Route
                path="/watch/:episodeId"
                element={
                  <Player />
                }
              />
              <Route
                path="/my-list"
                element={
                  <Guard>
                    <Browse />
                  </Guard>
                }
              />
              <Route
                path="/history"
                element={
                  <Guard>
                    <History />
                  </Guard>
                }
              />
              <Route
                path="/notifications"
                element={
                  <Guard>
                    <Notifications />
                  </Guard>
                }
              />
              <Route
                path="/profile"
                element={
                  <Guard>
                    <Account />
                  </Guard>
                }
              />
              {['terms', 'privacy'].map((key) => (
                <Route
                  key={key}
                  path={'/' + key}
                  element={
                    <div className="wrap page narrow">
                      <h1>{key === 'terms' ? 'Điều khoản' : 'Quyền riêng tư'}</h1>
                      <Result query={settings}>
                        {(s) => (
                          <p className="whitespace-pre-wrap">
                            {s[key === 'terms' ? 'TERMS' : 'PRIVACY'] || 'Chưa có nội dung công bố.'}
                          </p>
                        )}
                      </Result>
                    </div>
                  }
                />
              ))}
              <Route
                path="*"
                element={
                  <Empty>
                    <h1>404 · Không tìm thấy trang.</h1> <Link to="/">Về trang chủ</Link>
                  </Empty>
                }
              />
            </Routes>
          </Suspense>
        )}
      </Boundary>
      </Content>
      {!watch && <footer className="wrap row">
        <span className="mr-auto">© {settings.data?.SITE_NAME ?? 'MovieX'} · Beyond the screen</span>
        {settings.data?.CONTACT_EMAIL && <a href={'mailto:' + settings.data.CONTACT_EMAIL}>Liên hệ</a>}
        <Link to="/terms">Điều khoản</Link>
        <Link to="/privacy">Quyền riêng tư</Link>
      </footer>}
      <div role="status" className={notice ? 'toast' : ''}>
        {notice}
      </div>
    </>
  )
}
const router = createBrowserRouter([{ path: '*', element: <Shell /> }])
void bootstrap()
createRoot(document.getElementById('root')!).render(
  <MotionConfig reducedMotion="user">
    <QueryClientProvider client={cache}>
      <RouterProvider router={router} />
    </QueryClientProvider>
  </MotionConfig>,
)
