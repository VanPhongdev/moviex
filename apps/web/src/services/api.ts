import type { ZodType } from 'zod'

export async function get<T>(path: string, schema: ZodType<T>, signal: AbortSignal) {
  const response = await fetch('/api/v1' + path, {
    signal: AbortSignal.any([signal, AbortSignal.timeout(6000)]),
    headers: { Accept: 'application/json' },
  })
  if (!response.ok) throw new Error(`HTTP ${response.status}`)
  return schema.parse(await response.json())
}
