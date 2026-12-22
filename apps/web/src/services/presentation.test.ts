import { expect, test } from 'vitest'
import { artwork, availability, episodeName } from './presentation'

test('episode labels preserve custom names without repeating a default number', () => {
  for (const title of ['', ' TẬP  1 ', 'Tập 1'.normalize('NFD')])
    expect(episodeName({ number: 1, title })).toBe('Tập 1')
  expect(episodeName({ number: 2, title: 'Bến cuối' })).toBe('Tập 2 · Bến cuối')
})

test('illustrations follow the seed identity across slug changes and never override CMS artwork', () => {
  const film = { id: 'demo-movie-0', slug: 'ten-moi' }
  expect(artwork(film).src).toBeTruthy()
  expect(artwork({ ...film, posterId: 'poster' }).src).toBe('/media/artwork/poster')
  expect(artwork({ ...film, backdropId: 'back' }, true).src).toBe('/media/artwork/back')
  const unrelated = { id: 'other', slug: 'demo-movie-0' }
  expect(artwork(unrelated).src).toBeUndefined()
})

test('a trailer or coming-soon metadata never grants playback', () => {
  const pending = { playable: false, releaseStatus: 'COMPLETED' }
  expect(availability(pending, true)).toBe('Chưa có nguồn phát')
  expect(availability({ ...pending, trailerAvailable: true }, true)).toBe('Có trailer')
  expect(availability({ ...pending, releaseStatus: 'UPCOMING' }, true)).toBe('Sắp chiếu')
  const ready = { ...pending, playable: true }
  expect(availability(ready, true)).toBe('Đăng nhập để xem')
  expect(availability(ready, false)).toBe('Xem ngay')
  expect(availability({ ...ready, demoPlayable: true }, true)).toBe('Xem demo')
})