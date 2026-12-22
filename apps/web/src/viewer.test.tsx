import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { QueryClientProvider } from '@tanstack/react-query'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, expect, test, vi } from 'vitest'
import { Auth, Notifications } from './features/account'
import { filters } from './features/catalog'
import { resumeAt } from './features/player'
import { ApiError, cache, clearSession, login, request, safeNext, scope } from './services/session'
import { Bookmark } from './ui'

afterEach(() => {
  cleanup()
  clearSession(false)
  vi.unstubAllGlobals()
})
function setup(element: React.ReactNode, path = '/') {
  return render(
    <QueryClientProvider client={cache}>
      <MemoryRouter initialEntries={[path]}>{element}</MemoryRouter>
    </QueryClientProvider>,
  )
}
const grant = { accessToken: 'fixture', expiresIn: 600 }
const first = { id: 'one' }
function client() {
  const send = vi.fn().mockResolvedValueOnce(Response.json(grant)).mockResolvedValueOnce(Response.json(first))
  vi.stubGlobal('fetch', send)
  return send
}
test('local validation and safe redirects', async () => {
  const send = vi.fn()
  vi.stubGlobal('fetch', send)
  setup(<Auth />, '/register')
  fireEvent.click(screen.getByRole('button', { name: 'Đăng ký' }))
  expect(await screen.findByText(/Email không hợp lệ/)).toBeTruthy()
  expect(send).not.toHaveBeenCalled()
  for (const url of ['https://example.invalid', '//evil', '/\\evil', '/a/..//evil'])
    expect(safeNext(url)).toBe('/')
  expect(safeNext('/watch/abc')).toBe('/watch/abc')
})
test('concurrent unauthorized calls rotate once, forbidden never retries', async () => {
  const send = client()
  await login({})
  send.mockImplementation(async (url: string, options: RequestInit) => {
    if (url.endsWith('/refresh')) return Response.json({ ...grant, accessToken: 'rotated' })
    if (url.endsWith('/me')) return Response.json(first)
    if (url.endsWith('/denied')) return new Response(null, { status: 403 })
    return new Headers(options.headers).get('Authorization') === 'Bearer rotated'
      ? Response.json(true)
      : new Response(null, { status: 401 })
  })
  const get = (path: string) => request(path, 'GET', undefined, true)
  expect(await Promise.all([get('/a'), get('/b')])).toEqual([true, true])
  await expect(get('/denied')).rejects.toEqual(new ApiError(403))
  expect(send.mock.calls.filter(([url]) => url.endsWith('/refresh'))).toHaveLength(1)
})
test('bookmark rollback and cache isolation', async () => {
  const send = client()
  await login({})
  send
    .mockResolvedValueOnce(Response.json({ items: [{ movieId: 'film', saved: false }] }))
    .mockResolvedValueOnce(new Response(null, { status: 403 }))
    .mockResolvedValueOnce(Response.json({ items: [{ movieId: 'film', saved: false }] }))
  const view = setup(<Bookmark id="film" />)
  const button = screen.getByRole('button')
  await waitFor(() => expect(button.hasAttribute('disabled')).toBe(false))
  fireEvent.click(button)
  await waitFor(() => expect(send).toHaveBeenCalledTimes(5))
  expect(button.getAttribute('aria-pressed')).toBe('false')
  view.unmount()
  const old = scope('/users/me/bookmarks/film', true)
  expect(cache.getQueryData(old)).toBeTruthy()
  send.mockResolvedValueOnce(Response.json(grant)).mockResolvedValueOnce(Response.json({ id: 'two' }))
  await login({})
  expect(cache.getQueryData(old)).toBeUndefined()
  expect(scope(old[2], true)).not.toEqual(old)
})
test('filter allowlist and resume clamp', () => {
  expect(filters(new URLSearchParams('q=abc&role=ADMIN&kind=MOVIE&sort=rating'), '/series')).toBe(
    'q=abc&kind=TV_SERIES&sort=rating&limit=18',
  )
  const row = { completed: false, resumeSeconds: 6, durationSeconds: 10, revision: 1 }
  expect(resumeAt(row)).toBe(6)
  expect(resumeAt({ ...row, completed: true })).toBe(0)
  expect(resumeAt({ ...row, resumeSeconds: -1 })).toBe(0)
})
test('failed rotation removes private cached data', async () => {
  const send = client()
  await login({})
  const key = scope('/users/me/bookmarks', true)
  cache.setQueryData(key, { items: ['fixture'] })
  send.mockResolvedValueOnce(new Response(null, { status: 401 }))
    .mockResolvedValueOnce(new Response(null, { status: 403 }))
  await expect(request('/users/me', 'GET', undefined, true)).rejects.toEqual(new ApiError(403))
  expect(cache.getQueryData(key)).toBeUndefined()
  expect(send).toHaveBeenCalledTimes(4)
})
test('notification read invalidates inbox', async () => {
  const send = client()
  await login({})
  const item = { id: 'notice', title: 'Tin mới', body: 'Nội dung', deliveredAt: new Date().toISOString() }
  send
    .mockResolvedValueOnce(Response.json({ total: 1, items: [item], page: 1, totalPages: 1 }))
    .mockResolvedValueOnce(Response.json({}))
    .mockResolvedValueOnce(
      Response.json({ total: 1, items: [{ ...item, readAt: item.deliveredAt }], page: 1, totalPages: 1 }),
    )
  setup(<Notifications />)
  fireEvent.click(await screen.findByText('Đã đọc'))
  await waitFor(() => expect(screen.queryByText('Đã đọc')).toBeNull())
  expect(send.mock.calls[3][1].method).toBe('PATCH')
})
