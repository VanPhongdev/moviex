import { QueryClient, useQuery } from '@tanstack/react-query'
import { create } from 'zustand'
import { me, type Profile } from './models'

export const cache = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: 30000 } } })
export const useSession = create<{ user?: Profile; ready: boolean; error: boolean; epoch: number }>(() => ({
  ready: false,
  epoch: 0,
  error: false,
}))
export const useToast = create<{ message: string }>(() => ({ message: '' }))
let timeout: ReturnType<typeof setTimeout>
export function toast(message: string) {
  clearTimeout(timeout)
  useToast.setState({ message })
  timeout = setTimeout(() => useToast.setState({ message: '' }), 4000)
}
const messages: Record<number, string> = {
  400: 'Dữ liệu không hợp lệ. Vui lòng kiểm tra lại.',
  401: 'Phiên đã hết hạn. Hãy đăng nhập lại.',
  403: 'Bạn không có quyền thực hiện thao tác này.',
  404: 'Nội dung không còn khả dụng.',
  409: 'Dữ liệu đã thay đổi hoặc yêu cầu bị trùng.',
  413: 'Tệp vượt giới hạn cho phép.',
  429: 'Bạn thao tác quá nhanh. Thử lại sau một phút.',
  503: 'Dịch vụ tạm ngừng. Hãy thử lại sau.',
}
export class ApiError extends Error {
  constructor(public status: number) {
    super(messages[status] ?? 'Không thể kết nối. Vui lòng thử lại.')
  }
}
export const message = (error: unknown) =>
  error instanceof ApiError ? error.message : 'Không thể hoàn tất. Vui lòng thử lại.'
export function safeNext(value: string | null) {
  if (!value || !/^\/(?!\/)/.test(value) || /[\\\r\n\t]/.test(value)) return '/'
  const url = new URL(value, location.origin)
  return url.origin === location.origin && !url.pathname.startsWith('//') ? url.pathname + url.search : '/'
}
export const signIn = () => '/login?next=' + encodeURIComponent(location.pathname + location.search)
let access = ''
let expires = 0
let pending: Promise<void> | undefined
const channel = typeof BroadcastChannel !== 'undefined' ? new BroadcastChannel('moviex-account') : null
async function exclusive(run: () => Promise<void>) {
  if (navigator.locks) await navigator.locks.request('moviex-session', run)
  else await run()
}
export function clearSession(notify = true) {
  access = ''
  expires = 0
  cache.clear()
  useSession.setState((s) => ({ user: undefined, ready: true, error: false, epoch: s.epoch + 1 }))
  if (notify) channel?.postMessage('changed')
}
if (channel) channel.onmessage = () => clearSession(false)

async function raw<T>(
  path: string,
  method: string,
  body?: unknown,
  signal?: AbortSignal,
  token = '',
  progress?: (percent: number) => void,
): Promise<T> {
  const file = body instanceof FormData
  if (file && progress) {
    return new Promise<T>((resolve, reject) => {
      const xhr = new XMLHttpRequest()
      xhr.open(method, '/api/v1' + path)
      xhr.setRequestHeader('Authorization', 'Bearer ' + token)
      xhr.responseType = 'json'
      xhr.upload.onprogress = (e) => {
        if (e.lengthComputable) progress(Math.floor(100 * e.loaded / e.total))
      }
      xhr.onload = () => xhr.status >= 200 && xhr.status < 300 && xhr.response
        ? resolve(xhr.response) : reject(new ApiError(xhr.status))
      xhr.onerror = xhr.onabort = () => reject(new ApiError(0))
      const abort = () => xhr.abort()
      signal?.throwIfAborted()
      signal?.addEventListener('abort', abort)
      xhr.onloadend = () => signal?.removeEventListener('abort', abort)
      xhr.send(body)
    })
  }
  const response = await fetch('/api/v1' + path, {
    method,
    credentials: 'include',
    signal: AbortSignal.any([AbortSignal.timeout(20000), ...(signal ? [signal] : [])]),
    headers: {
      ...(token && { Authorization: 'Bearer ' + token }),
      ...(!file && body !== undefined && { 'Content-Type': 'application/json' }),
    },
    body: file ? body : JSON.stringify(body),
    keepalive: method === 'PUT' && path.startsWith(me + '/history/'),
  })
  if (!response.ok) throw new ApiError(response.status)
  if (method === 'GET' && (path === me + '/avatar' || /^\/admin\/media\/[\w-]+\/preview$/.test(path)))
    return (await response.blob()) as T
  return response.status === 204 ? (undefined as T) : response.json()
}
type Grant = { accessToken: string; expiresIn: number }
async function adopt(grant: Grant, epoch: number) {
  const user = await raw<Profile>(me, 'GET', undefined, undefined, grant.accessToken)
  const current = useSession.getState()
  if (current.epoch !== epoch || (current.user && user.id !== current.user.id)) throw new ApiError(401)
  access = grant.accessToken
  expires = Date.now() + grant.expiresIn * 1000 - 20000
  useSession.setState({ user, ready: true, error: false })
}
export function refresh(initial = false) {
  const { epoch } = useSession.getState()
  return (pending ??= exclusive(async () => {
    if (useSession.getState().epoch !== epoch) throw new ApiError(401)
    const grant = await raw<Grant | undefined>(initial ? '/auth/bootstrap' : '/auth/refresh', 'POST')
    if (grant) await adopt(grant, epoch)
    else useSession.setState({ ready: true, error: false })
  })
    .catch((error) => {
      if (epoch === useSession.getState().epoch) {
        clearSession(false)
        if (initial && !(error instanceof ApiError && error.status === 401)) {
          useSession.setState({ error: true })
        } else if (!initial) {
          toast(message(error))
        }
      }
      throw error
    })
    .finally(() => {
      pending = undefined
    }))
}
export const bootstrap = () => refresh(true).catch(() => undefined)
export async function login(data: object) {
  await exclusive(async () => {
    const grant = await raw<Grant>('/auth/login', 'POST', data)
    clearSession()
    await adopt(grant, useSession.getState().epoch)
  })
}
export async function request<T>(
  path: string,
  method = 'GET',
  body?: unknown,
  privateRoute = false,
  signal?: AbortSignal,
  progress?: (percent: number) => void,
): Promise<T> {
  if (!privateRoute) return raw<T>(path, method, body, signal)
  const { epoch, user } = useSession.getState()
  if (!user) throw new ApiError(401)
  if (Date.now() >= expires) await refresh()
  for (let attempt = 0; ; attempt++) {
    if (epoch !== useSession.getState().epoch) throw new ApiError(401)
    const token = access
    try {
      const value = await raw<T>(path, method, body, signal, token, progress)
      if (epoch !== useSession.getState().epoch) throw new ApiError(401)
      return value
    } catch (err) {
      if (
        !(err instanceof ApiError && err.status === 401) ||
        path === '/auth/change-password' ||
        epoch !== useSession.getState().epoch
      )
        throw err
      if (attempt) {
        clearSession(false)
        throw err
      }
      if (token === access) await refresh()
    }
  }
}
export async function logout(all = false) {
  if (all) await request('/auth/logout-all', 'POST', undefined, true)
  else await exclusive(() => raw<void>('/auth/logout', 'POST'))
  clearSession()
}
export const scope = (path: string, personal: boolean) => {
  const { user, epoch } = useSession.getState()
  return [personal ? user?.id : 'public', epoch, path] as const
}
export function useData<T>(path: string, personal = false, enabled = true, poll?: number) {
  const { user } = useSession()
  return useQuery({
    queryKey: scope(path, personal),
    enabled: enabled && (!personal || !!user),
    queryFn: ({ signal }) => request<T>(path, 'GET', undefined, personal, signal),
    refetchInterval: poll ?? false,
  })
}
export const invalidate = (...paths: string[]) =>
  cache.invalidateQueries({
    predicate: (query) => paths.some((path) => String(query.queryKey[2]).startsWith(path)),
  })
export async function change(path: string, method: string, body?: unknown, ...paths: string[]) {
  try {
    await request(path, method, body, true)
    await invalidate(...paths)
    return true
  } catch (error) {
    toast(message(error))
    return false
  }
}
