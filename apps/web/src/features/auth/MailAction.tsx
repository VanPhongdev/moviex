import { useEffect, useState, type FormEvent } from 'react'

type Action = 'verify-email' | 'reset-password'

export function MailAction({ action }: { action: Action }) {
  const reset = action === 'reset-password'
  const [token, setToken] = useState(() => new URLSearchParams(location.hash.slice(1)).get('token'))
  const [busy, setBusy] = useState(false)
  const [done, setDone] = useState(false)
  const [error, setError] = useState('')
  useEffect(() => {
    history.replaceState(history.state, '', location.pathname)
  }, [])

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!token || busy) return
    const form = event.currentTarget
    const data = new FormData(form)
    const newPassword = String(data.get('newPassword') ?? '')
    if (reset && ([...newPassword].length < 12 || !newPassword.trim() || new TextEncoder().encode(newPassword).length > 72)) {
      setError('Mật khẩu cần ít nhất 12 ký tự và tối đa 72 byte UTF-8.')
      return
    }
    if (reset && newPassword !== data.get('confirm')) {
      setError('Hai mật khẩu chưa khớp.')
      return
    }
    setBusy(true)
    setError('')
    try {
      const response = await fetch('/api/v1/auth/' + action, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(reset ? { token, newPassword } : { token }),
        credentials: 'omit', signal: AbortSignal.timeout(15000),
      })
      if (response.status === 204) {
        form.reset()
        setToken(null)
        setDone(true)
      } else if (response.status === 400) {
        setToken(null)
      } else if (response.status === 429) {
        setError('Quá nhiều yêu cầu. Vui lòng thử lại sau một phút.')
      } else {
        setError('Chưa thể xử lý yêu cầu. Vui lòng thử lại.')
      }
    } catch {
      setError('Không nhận được phản hồi. Kiểm tra kết nối và thử lại.')
    } finally {
      setBusy(false)
    }
  }

  const title = reset ? 'Đặt lại mật khẩu' : 'Xác minh email'
  return (
    <main className="scene flex min-h-dvh items-center px-[7vw] py-10">
      <section className="w-full max-w-md rounded-2xl border border-white/15 bg-zinc-950/95 p-7">
        <a href="/" className="text-2xl font-black tracking-tighter">Movie<span className="text-brand">X</span></a>
        <h1 className="mt-8 text-3xl font-bold">{title}</h1>
        <div role="status" className="mt-4 text-zinc-200">
          {done ? (reset ? 'Đã đổi mật khẩu và kết thúc các phiên đăng nhập.' : 'Email của bạn đã được xác minh.')
            : !token ? 'Liên kết không hợp lệ hoặc đã hết hạn. Hãy mở lại thư mới nhất hoặc yêu cầu liên kết mới.'
            : reset ? 'Dùng ít nhất 12 ký tự và tối đa 72 byte UTF-8.' : 'Nhấn xác nhận để kích hoạt tài khoản MovieX.'}
        </div>
        {!token && <a className="btn mt-6" href={done ? '/login' : reset ? '/forgot-password' : '/resend-verification'}>
          {done ? 'Đăng nhập' : 'Yêu cầu liên kết mới'}</a>}
        {token && <form onSubmit={submit} className="mt-6 space-y-4">
          {reset && ['newPassword', 'confirm'].map(name => (
            <label key={name} className="block text-sm">
              {name === 'confirm' ? 'Nhập lại mật khẩu' : 'Mật khẩu mới'}
              <input name={name} type="password" autoComplete="new-password" required
                className="mt-2 block w-full rounded-lg border border-zinc-600 bg-zinc-900 p-3" />
            </label>
          ))}
          {error && <p role="alert" className="text-red-300">{error}</p>}
          <button type="submit" disabled={busy} className="w-full rounded-lg bg-red-700 p-3 font-semibold hover:bg-red-800 disabled:opacity-60">
            {busy ? 'Đang xử lý…' : title}
          </button>
        </form>}
      </section>
    </main>
  )
}
