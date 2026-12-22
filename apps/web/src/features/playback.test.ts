import { afterEach, expect, test, vi } from 'vitest'
import { clock, doubleTap, renewalDelay, resolveSource, saver } from './playback'
import { clampPanel, hoverDelay, leaveDelay } from './Preview'
import { clearSession, login } from '../services/session'

afterEach(() => {
  vi.unstubAllGlobals()
  clearSession(false)
})

test('hover dwell, crossing delay and four viewport edges', () => {
  expect([hoverDelay, leaveDelay]).toEqual([260, 140])
  for (const size of [310, 348]) {
    expect(clampPanel(-4, size, 12, 600)).toBe(12)
    expect(clampPanel(599, size, 12, 600) + size).toBe(600)
    expect(clampPanel(300, size, 12, 600)).toBe(300 - size / 2)
  }
})
test('double tap requires same outer zone within 280ms', () => {
  for (const side of [-1, 0, 1]) {
    const first = { side, at: 100 }
    expect(doubleTap(first, { side, at: 380 })).toBe(10 * side)
    expect(doubleTap(first, { side, at: 381 })).toBe(0)
    expect(doubleTap(first, { side: -side, at: 110 })).toBe(0)
  }
})
test('quality fallback preserves requested height and respects capabilities', () => {
  const mp4 = { type: 'MP4', height: null, url: 'video.mp4' }
  const hls = { type: 'HLS_MASTER', height: null, url: 'master.m3u8' }
  const level = { type: 'HLS_VARIANT', height: 360, url: '360.m3u8' }
  expect(resolveSource([mp4, hls], '360', true).stream).toBe(hls)
  expect(resolveSource([mp4, hls, level], '360', true).stream).toBe(level)
  expect(resolveSource([mp4, hls], 'Auto', false).stream).toBe(mp4)
  expect(resolveSource([], 'Auto', true).stream).toBeUndefined()
})
test('ticket renews a minute early or halfway for short grants', () => {
  expect(renewalDelay(900)).toBe(840000)
  expect(renewalDelay(20)).toBe(10000)
  expect(clock(3602.8)).toBe('01:00:02')
})
const initial = { revision: 4, durationSeconds: 30, resumeSeconds: 0, completed: false }
async function setup() {
  const send = vi
    .fn()
    .mockResolvedValueOnce(Response.json({ accessToken: 'fixture', expiresIn: 600 }))
    .mockResolvedValueOnce(Response.json({ id: 'viewer' }))
  vi.stubGlobal('fetch', send)
  await login({})
  send.mockClear()
  return send
}
test('serial progress uses acknowledged revision, merges duplicates and clamps', async () => {
  const send = await setup()
  send
    .mockResolvedValueOnce(Response.json({ revision: 5 }))
    .mockResolvedValueOnce(Response.json({ revision: 6 }))
  const save = saver('test', initial, vi.fn())
  expect(await Promise.all([save(9.9), save(9), save(40)])).toEqual([true, true, true])
  expect(send.mock.calls.map(([, init]) => JSON.parse(init.body))).toEqual([
    { revision: 4, seconds: 9 },
    { revision: 5, seconds: 30 },
  ])
})
test('409 reads the remote position once and stops stale saves', async () => {
  const send = await setup()
  send
    .mockResolvedValueOnce(new Response(null, { status: 409 }))
    .mockResolvedValueOnce(Response.json({ ...initial, resumeSeconds: 8 }))
  const notify = vi.fn(),
    save = saver('test', initial, notify)
  expect(await save(12)).toBe(false)
  expect(await save(13, true)).toBe(false)
  expect(send.mock.calls.map(([, init]) => init.method)).toEqual(['PUT', 'GET'])
  expect(notify).toHaveBeenLastCalledWith(expect.stringContaining('00:08'))
})
test('offline writes require explicit retry and a matching account epoch', async () => {
  const send = await setup()
  send.mockRejectedValueOnce(new TypeError()).mockResolvedValueOnce(Response.json({ revision: 5 }))
  const save = saver('test', initial, vi.fn())
  expect(await save(2)).toBe(false)
  expect(await save(3)).toBe(false)
  expect(await save(3, true)).toBe(true)
  const queued = save(5)
  clearSession(false)
  expect(await queued).toBe(false)
  expect(send).toHaveBeenCalledTimes(2)
})
