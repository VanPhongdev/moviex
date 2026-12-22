export type Page<T> = { items: T[]; page: number; total: number; totalPages: number }
export type Label = { id: string; name: string; slug: string }
export type Episode = { id: string; number: number; title: string; durationSeconds?: number | null; playable: boolean; demoPlayable?: boolean }
export type Film = {
  id: string
  title: string
  slug: string
  originalTitle: string | null
  kind: 'MOVIE' | 'TV_SERIES'
  trailerAvailable?: boolean
  posterId: string | null
  backdropId: string | null
  releaseYear: number
  releaseDate: string | null
  genres: Label[]
  countries: Label[]
  ageRating: string
  quality: string | null
  durationSeconds: number | null
  playable: boolean
  demoPlayable?: boolean
  language: string
  ratingCount: number
  ratingAverage: number | null
  releaseStatus: string
}
export type Detail = Film & {
  synopsis: string
  trailerId: string | null
  imdbScore: number | null
  feature: Episode | null
  seasons: { id: string; number: number; episodes: Episode[] }[]
  credits: { role: string; characterName: string; person: { id: string; name: string } }[]
}
export const episodes = (film?: Detail) =>
  film?.feature ? [film.feature] : (film?.seasons.flatMap((s) => s.episodes).filter((e) => e.playable) ?? [])
export type Recent = {
  posterId?: string | null
  backdropId?: string | null
  episodeId: string
  movieId: string
  title: string
  slug: string
  seasonNumber: number
  episodeNumber: number
  percent: number
  lastWatchedAt: string
  completed: boolean
}
export type Profile = {
  role: 'ADMIN' | 'USER'
  id: string
  email: string
  displayName: string
  avatar: string | null
  preferences: { releases: boolean; replies: boolean; broadcasts: boolean }
}
export type Settings = {
  SITE_NAME: string
  MAINTENANCE: boolean
  COMMENTS_ENABLED: boolean
  LOGO?: string
  FAVICON?: string
  CONTACT_EMAIL?: string
  TERMS?: string
  PRIVACY?: string
  VIDEO: { autoplayNext: boolean }
}
export const me = '/users/me'
export const art = (id: string) => '/media/artwork/' + encodeURIComponent(id)
export const detail = (slug: string) => '/movie/' + encodeURIComponent(slug)
export const watch = (id: string) => '/watch/' + encodeURIComponent(id)
export const date = (iso: string) => new Date(iso).toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' })
