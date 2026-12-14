import { expect, it } from 'vitest'
import { buckets } from './Dashboard'
import { instant, local } from './common'

it('keeps exclusive dashboard end dates and fills missing UTC days', () => {
  expect(buckets([{ bucket: '2026-12-14', count: 7 }], '2026-12-13', '2026-12-15', 'day')).toEqual([
    { name: '2026-12-13', count: 0 },
    { name: '2026-12-14', count: 7 },
  ])
})

it('keeps partial Monday and calendar month buckets across years', () => {
  expect(buckets([], '2026-01-04', '2026-01-06', 'week').map((p) => p.name)).toEqual([
    '2025-12-29',
    '2026-01-05',
  ])
  expect(buckets([], '2025-12-31', '2026-02-01', 'month').map((p) => p.name)).toEqual([
    '2025-12-01',
    '2026-01-01',
  ])
})

it('round trips Vietnam scheduling time independently of browser timezone', () => {
  const iso = '2026-12-31T18:15:30.000Z'
  expect(local(iso)).toBe('2027-01-01T01:15:30')
  expect(instant(local(iso))).toBe(iso)
})
