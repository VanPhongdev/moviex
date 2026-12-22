import { useEffect, useState } from 'react'
import { useLocation } from 'react-router-dom'
import { useData } from './services/session'
import { art, type Detail } from './services/models'

const titles: Record<string, string> = {
  '/': 'Trang chủ', '/movies': 'Phim lẻ', '/series': 'Phim bộ', '/browse': 'Khám phá', '/search': 'Tìm kiếm',
  '/terms': 'Điều khoản', '/privacy': 'Quyền riêng tư', '/login': 'Đăng nhập', '/register': 'Đăng ký',
  '/forgot-password': 'Quên mật khẩu', '/reset-password': 'Đặt lại mật khẩu', '/verify-email': 'Xác minh email',
  '/resend-verification': 'Gửi lại email', '/profile': 'Hồ sơ', '/notifications': 'Thông báo',
  '/my-list': 'Danh sách của tôi', '/history': 'Lịch sử', '/health': 'Kết nối',
}
export function DocumentHead() {
  const { pathname, search } = useLocation()
  const movie = /^\/movie\/[^/]+$/.test(pathname)
  const query = useData<Detail>('/movies/' + pathname.slice(7), false, movie)
  const [online, set] = useState(navigator.onLine)
  useEffect(() => {
    const sync = () => set(navigator.onLine)
    window.addEventListener('offline',sync)
    window.addEventListener('online',sync)
    return () => {
      window.removeEventListener('offline',sync)
      window.removeEventListener('online',sync)
    }
  }, [])
  useEffect(() => {
    const film = movie ? query.data : undefined
    const indexable = /^\/(movies|series|browse|terms|privacy)?$/.test(pathname) || !!film
    const title = film?.title ?? (movie ? 'Chi tiết phim' : pathname.startsWith('/admin') ? 'Quản trị'
      : pathname.startsWith('/watch/') ? 'Xem phim' : titles[pathname] ?? 'Không tìm thấy trang')
    document.title = title + ' · MovieX'
    const description = film?.synopsis.slice(0, 165) || title + ' · Khám phá thế giới điện ảnh trên MovieX.'
    const managed: HTMLElement[] = []
    function add(tag: string, attrs: Record<string,string>) {
      const node = document.createElement(tag)
      for (const [key,value] of Object.entries(attrs)) node.setAttribute(key,value)
      document.head.append(node)
      managed.push(node)
    }
    document.querySelector('meta[name="robots"]')?.setAttribute('content',indexable ? 'index,follow' : 'noindex,nofollow')
    document.querySelector('meta[name="description"]')?.setAttribute('content',description)
    document.querySelector('meta[property="og:title"]')?.setAttribute('content',document.title)
    document.querySelector('meta[property="og:description"]')?.setAttribute('content',description)
    if (indexable) {
      const url = location.origin + pathname
      add('link', { rel:'canonical', href:url })
      add('meta', { property:'og:url', content:url })
      const image = film?.backdropId || film?.posterId
      if (image) add('meta',{property:'og:image',content:location.origin + art(image)})
    }
    return () => managed.forEach(node => node.remove())
  }, [movie, pathname, search, query.data])
  return online ? null : <div className="offline" role="status">Đang ngoại tuyến · Dữ liệu sẽ cập nhật khi có mạng.</div>
}