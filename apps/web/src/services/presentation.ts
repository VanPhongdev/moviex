import large from '../assets/banner-1672.webp'
import small from '../assets/banner-900.webp'
import { art, type Episode, type Film } from './models'

const posters = import.meta.glob<string>('../assets/poster-*.webp', { eager: true, query: '?url', import: 'default' })
// The bundled illustrations correspond to the first ten stable IDs in prisma/catalog.ts.
const samples = new Map(Array.from({ length: 10 }, (_, i) =>
  ['demo-movie-' + i, posters['../assets/poster-' + i + '.webp']] as const))

type Artwork = { id?: string; movieId?: string; posterId?: string | null; backdropId?: string | null }
export function artwork(film: Artwork, wide = false, banner?: string | null) {
  const id = film.movieId ?? film.id ?? ''
  const asset = wide ? banner || film.backdropId || film.posterId : film.posterId
  if (asset) return { src: art(asset), sample: false }
  if (wide && id === 'demo-movie-0') return { src: large, srcSet: small + ' 900w, ' + large + ' 1672w', sample: true }
  return { src: samples.get(id), sample: true }
}

export function episodeName(e: Pick<Episode, 'number' | 'title'>) {
  const name = e.title.trim().normalize('NFC')
  const prefix = 'Tập ' + e.number
  return !name || name.replace(/\s+/g, ' ').toLowerCase() === prefix.toLowerCase() ? prefix : prefix + ' · ' + name
}

export function availability(film: Pick<Film, 'playable' | 'demoPlayable' | 'releaseStatus' | 'trailerAvailable'>, guest: boolean) {
  if (film.playable) return guest ? film.demoPlayable ? 'Xem demo' : 'Đăng nhập để xem' : 'Xem ngay'
  if (film.releaseStatus === 'UPCOMING') return 'Sắp chiếu'
  return film.trailerAvailable ? 'Có trailer' : 'Chưa có nguồn phát'
}