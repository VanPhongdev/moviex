import { useEffect, useState } from 'react'
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import { z } from 'zod'
import { zodResolver } from '@hookform/resolvers/zod'
import { useForm } from 'react-hook-form'
import { date, detail, me, type Page, type Profile, type Recent } from '../services/models'
import {
  ApiError,
  change,
  clearSession,
  login,
  logout,
  message,
  request,
  safeNext,
  toast,
  useData,
} from '../services/session'
import { Button, Empty, Field, Modal, Pager, Result } from '../ui'
import { RecentCard } from './catalog'

const password = z
  .string()
  .refine(
    (v) => [...v].length >= 12 && !!v.trim() && !v.includes('\0') && new TextEncoder().encode(v).length <= 72,
    'Cần ít nhất 12 ký tự và tối đa 72 byte UTF-8.',
  )
const titles: Record<string, string> = {
  '/login': 'Đăng nhập',
  '/register': 'Đăng ký',
  '/resend-verification': 'Gửi lại thư xác minh',
  '/forgot-password': 'Quên mật khẩu',
}
export function Auth() {
  const { pathname } = useLocation()
  const [params] = useSearchParams()
  const navigate = useNavigate()
  const signup = pathname === '/register',
    signin = pathname === '/login'
  const [done, set] = useState(false)
  const schema = z.object({
    email: z.string().trim().pipe(z.email('Email không hợp lệ.')),
    displayName: signup ? z.string().trim().min(1, 'Nhập họ tên.').max(80) : z.string().optional(),
    password: signup || signin ? password : z.string().optional(),
  })
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
    setError,
  } = useForm({ resolver: zodResolver(schema) })
  return (
    <div className="scene auth">
      <section className="panel stack">
        <h1>{titles[pathname]}</h1>
        {done ? (
          <p role="status">
            {signup
              ? 'Đã đăng ký. Mở thư xác minh để kích hoạt tài khoản.'
              : 'Nếu tài khoản đủ điều kiện, hãy kiểm tra thư trong hộp thư local.'}
          </p>
        ) : (
          <form
            className="stack"
            noValidate
            onSubmit={handleSubmit(async (data) => {
              try {
                if (signin) {
                  await login(data)
                  navigate(safeNext(params.get('next')), { replace: true })
                } else {
                  await request('/auth' + pathname, 'POST', data)
                  set(true)
                }
              } catch (error) {
                const status = error instanceof ApiError ? error.status : 0
                setError('root', {
                  message:
                    status === 401
                      ? 'Email hoặc mật khẩu sai, tài khoản chưa xác minh hoặc đã bị khóa.'
                      : status === 409
                        ? 'Email đã được sử dụng.'
                        : message(error),
                })
              }
            })}
          >
            {signup && (
              <Field
                label="Họ tên"
                autoComplete="name"
                {...register('displayName')}
                error={errors.displayName?.message}
              />
            )}
            <Field
              label="Email"
              type="email"
              autoComplete="email"
              {...register('email')}
              error={errors.email?.message}
            />
            {(signup || signin) && (
              <Field
                label="Mật khẩu"
                type="password"
                autoComplete={signup ? 'new-password' : 'current-password'}
                {...register('password')}
                error={errors.password?.message}
              />
            )}
            {errors.root && <p role="alert">{errors.root.message}</p>}
            <Button className="primary" disabled={isSubmitting}>
              {titles[pathname]}
            </Button>
          </form>
        )}
        <div className="row">
          {Object.entries(titles)
            .filter(([path]) => path !== pathname)
            .map(([path, title]) => (
              <Link key={path} to={path + location.search}>
                {title}
              </Link>
            ))}
        </div>
      </section>
    </div>
  )
}
type Session = { id: string; current: boolean; createdAt: string; expiresAt: string }
type Stats = { bookmarks: number; watchedEpisodes: number; ratings: number; comments: number }
function Avatar({ profile }: { profile: Profile }) {
  const [url, set] = useState('')
  useEffect(() => {
    if (!profile.avatar?.startsWith('/api/')) return
    let active = true,
      src = ''
    request<Blob>(me + '/avatar', 'GET', undefined, true)
      .then((blob) => {
        if (active) {
          src = URL.createObjectURL(blob)
          set(src)
        }
      })
      .catch((e) => toast(message(e)))
    return () => {
      active = false
      URL.revokeObjectURL(src)
    }
  }, [profile])
  const src = profile.avatar?.startsWith('data:') ? profile.avatar : url
  return (
    <div className="row">
      {src && <img className="rounded-full size-20 object-cover" alt="Ảnh đại diện" src={src} />}
      <Field
        type="file"
        label="Ảnh đại diện · JPEG/PNG, tối đa 2 MiB"
        accept="image/jpeg,image/png"
        onChange={async (e) => {
          const file = e.target.files?.[0]
          if (!file) return
          if (file.size > 2097152 || !['image/png', 'image/jpeg'].includes(file.type))
            return toast('Ảnh không hợp lệ.')
          const data = new FormData()
          data.append('file', file)
          if (await change(me + '/avatar', 'POST', data, me)) toast('Đã đổi ảnh đại diện')
        }}
      />
    </div>
  )
}
function PasswordForm() {
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm({
    resolver: zodResolver(z.object({ currentPassword: password, newPassword: password })),
  })
  return (
    <form
      className="panel stack"
      onSubmit={handleSubmit(async (values) => {
        try {
          await request('/auth/change-password', 'POST', values, true)
          clearSession()
          toast('Đã đổi mật khẩu. Vui lòng đăng nhập lại.')
        } catch (e) {
          setError('root', {
            message: e instanceof ApiError && e.status === 401 ? 'Sai mật khẩu hiện tại.' : message(e),
          })
        }
      })}
    >
      <h2>Đổi mật khẩu</h2>
      <Field
        type="password"
        autoComplete="current-password"
        label="Mật khẩu hiện tại"
        {...register('currentPassword')}
        error={errors.currentPassword?.message}
      />
      <Field
        type="password"
        autoComplete="new-password"
        label="Mật khẩu mới"
        {...register('newPassword')}
        error={errors.newPassword?.message}
      />
      {errors.root && <p role="alert">{errors.root.message}</p>}
      <Button disabled={isSubmitting}>Đổi mật khẩu và đăng xuất</Button>
    </form>
  )
}
export function Account() {
  const profile = useData<Profile>(me, true)
  const sessions = useData<Session[]>(me + '/sessions', true)
  const stats = useData<Stats>(me + '/stats', true)
  const prefs = { releases: 'Phim và tập mới', replies: 'Phản hồi bình luận', broadcasts: 'Thông báo MovieX' }
  const exit = (all: boolean) => logout(all).catch((e) => toast(message(e)))
  return (
    <div className="page wrap narrow stack">
      <h1>Hồ sơ</h1>
      <Result query={profile}>
        {(p) => (
          <section className="stack panel">
            <div className="row justify-between">
              <b>{p.email}</b>
              <Button onClick={() => exit(false)}>Đăng xuất</Button>
            </div>
            <Avatar profile={p} />
            <form
              className="row"
              onSubmit={async (e) => {
                e.preventDefault()
                const displayName = String(new FormData(e.currentTarget).get('displayName')).trim()
                if (await change(me, 'PATCH', { displayName }, me, '/movies/')) toast('Đã lưu hồ sơ')
              }}
            >
              <Field label="Họ tên" required maxLength={80} name="displayName" defaultValue={p.displayName} />
              <Button className="primary">Lưu hồ sơ</Button>
            </form>
            <h2>Nhận thông báo</h2>
            {(Object.keys(prefs) as (keyof typeof prefs)[]).map((key) => (
              <label key={key}>
                <input
                  type="checkbox"
                  checked={p.preferences[key]}
                  onChange={(e) => void change(me + '/preferences', 'PATCH', { [key]: e.target.checked }, me)}
                />{' '}
                {prefs[key]}
              </label>
            ))}
          </section>
        )}
      </Result>
      <Result query={stats}>
        {(s) => (
          <div className="panel row">
            <Link to="/my-list">{s.bookmarks} phim đã lưu</Link>
            <Link to="/history">{s.watchedEpisodes} tập đã xem</Link>
            <span>{s.ratings} đánh giá</span>
            <span>{s.comments} bình luận</span>
          </div>
        )}
      </Result>
      <PasswordForm />
      <section className="panel stack">
        <h2>Phiên đăng nhập</h2>
        <Result query={sessions}>
          {(items) =>
            items.map((s) => (
              <div key={s.id} className="row justify-between">
                <p>
                  {s.current ? 'Phiên này' : 'Đăng nhập'} · {date(s.createdAt)}
                </p>
                <Button
                  onClick={() =>
                    s.current
                      ? exit(false)
                      : void change(me + '/sessions/' + s.id, 'DELETE', undefined, me + '/sessions')
                  }
                >
                  Thu hồi
                </Button>
              </div>
            ))
          }
        </Result>
        <Button onClick={() => exit(true)}>Đăng xuất tất cả</Button>
      </section>
    </div>
  )
}
type Notice = {
  id: string
  title: string
  body: string
  readAt: string | null
  deliveredAt: string
  movie: { slug: string } | null
}
export function Notifications() {
  const [page, go] = useState(1)
  const path = me + '/notifications'
  const list = useData<Page<Notice>>(path + '?page=' + page, true)
  const update = (suffix: string, method: string) => change(path + suffix, method, undefined, path)
  return (
    <div className="wrap page narrow stack">
      <h1>Thông báo</h1>
      <Result query={list}>
        {(data) => (
          <>
            {data.total ? (
              <Button onClick={() => update('/read-all', 'POST')}>Đánh dấu đã đọc tất cả</Button>
            ) : (
              <Empty>Chưa có thông báo.</Empty>
            )}
            {data.items.map((n) => (
              <article className="panel stack" key={n.id}>
                <h2>
                  {!n.readAt && <span className="accent">● Chưa đọc · </span>}
                  {n.title}
                </h2>
                <p className="whitespace-pre-wrap">{n.body}</p>
                <div className="row">
                  {date(n.deliveredAt)}
                  {n.movie && <Link to={detail(n.movie.slug)}>Chi tiết</Link>}
                  {!n.readAt && <Button onClick={() => update('/' + n.id + '/read', 'PATCH')}>Đã đọc</Button>}
                  <Button onClick={() => update('/' + n.id, 'DELETE')}>Xóa</Button>
                </div>
              </article>
            ))}
            <Pager {...data} go={go} />
          </>
        )}
      </Result>
    </div>
  )
}
export function History() {
  const [params, set] = useSearchParams()
  const [confirming, show] = useState(false)
  const path = me + '/history'
  const query = useData<Page<Recent>>(path + '?' + params, true)
  async function remove(suffix = '') {
    if (
      await change(
        path + suffix,
        'DELETE',
        undefined,
        path,
        me + '/continue-watching',
        me + '/stats',
        me + '/recommendations',
      )
    ) {
      show(false)
      toast('Đã cập nhật lịch sử')
    }
  }
  function filter(key: string, value: string) {
    const next = new URLSearchParams(params)
    next.delete('page')
    if (value) next.set(key, value)
    else next.delete(key)
    set(next)
  }
  return (
    <div className="page wrap">
      <h1>Lịch sử xem</h1>
      <div className="row mb-6">
        <select
          aria-label="Hoàn thành"
          value={params.get('status') ?? ''}
          onChange={(e) => filter('status', e.target.value)}
        >
          <option value="">Tất cả</option>
          <option value="unfinished">Đang xem</option>
          <option value="completed">Đã xem xong</option>
        </select>
        <select
          aria-label="Thứ tự"
          value={params.get('sort') ?? 'recent'}
          onChange={(e) => filter('sort', e.target.value)}
        >
          <option value="recent">Mới nhất</option>
          <option value="oldest">Cũ nhất</option>
        </select>
        <Button disabled={!query.data?.total} onClick={() => show(true)}>
          Xóa tất cả
        </Button>
      </div>
      {confirming && (
        <Modal title="Xóa toàn bộ lịch sử xem?" close={() => show(false)}>
          <div className="row">
            <Button onClick={() => show(false)}>Hủy</Button>
            <Button className="primary" onClick={() => remove()}>
              Xác nhận xóa
            </Button>
          </div>
        </Modal>
      )}
      <Result query={query}>
        {(data) => (
          <>
            {data.items.length ? (
              <div className="cards historyGrid">
                {data.items.map((item) => (
                  <div className="stack" key={item.episodeId}>
                    <RecentCard item={item} />
                    {date(item.lastWatchedAt)}
                    <Button onClick={() => remove('/' + item.episodeId)}>Xóa</Button>
                  </div>
                ))}
              </div>
            ) : (
              <Empty />
            )}
            <Pager {...data} go={(n) => filter('page', String(n))} />
          </>
        )}
      </Result>
    </div>
  )
}
