export type DatabaseMode = 'dev' | 'test' | 'shadow'

export function databaseUrl(value: string | undefined, mode: DatabaseMode) {
  const invalid = new Error('Cần URL MySQL local hợp lệ cho moviex_' + mode)
  if (!value || !/^mysql:\/\/[^/?#\\\s]+@(localhost|127\.0\.0\.1)(:\d+)?\/moviex_[a-z]+$/.test(value)) {
    throw invalid
  }
  try {
    const url = new URL(value)
    const username = decodeURIComponent(url.username)
    if (!/^[a-zA-Z0-9_-]{1,32}$/.test(username) || username.toLowerCase() === 'root' ||
        !url.password || url.port === '0' || url.pathname !== '/moviex_' + mode ||
        /[\r\n\0]/.test(decodeURIComponent(url.password))) throw invalid
    return url
  } catch {
    throw invalid
  }
}
