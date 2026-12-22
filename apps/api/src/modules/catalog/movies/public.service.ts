import { demoEpisodes } from '../../media/demo.js'
import { BadRequestException, Injectable } from '@nestjs/common'
import type { Prisma } from '../../../generated/prisma/client.js'
import { CatalogStore, pageOf, required, visible } from '../store.js'
import { artwork, availability, readySource, publicId } from '../media.js'
import type { Browse } from '../catalog.dto.js'
import { ranking, type Feed, type Rank, type Personal } from './ranking.js'

const label = { id: true, name: true, slug: true }
const card = {
  _count: { select: { seasons: { where: { ...visible, episodes: { some: {
    ...visible, sources: { some: { ...readySource, type: 'MP4' } },
  } } } } } },
  id: true, slug: true, title: true, originalTitle: true, kind: true, releaseYear: true, releaseDate: true,
  durationSeconds: true, language: true, ageRating: true, quality: true, releaseStatus: true,
  featured: true, publishedAt: true, poster: artwork, backdrop: artwork, trailer: artwork,
  genres: { select: { genre: { select: label } }, orderBy: { genreId: 'asc' } },
  countries: { select: { country: { select: label } }, orderBy: { countryId: 'asc' } },
} as const satisfies Prisma.MovieSelect

function serialize(row: Prisma.MovieGetPayload<{ select: typeof card }>) {
  const { poster, backdrop, trailer, genres, countries, releaseDate, _count, ...movie } = row
  return {
    ...movie, ...availability(_count.seasons > 0), releaseDate: releaseDate?.toISOString().slice(0, 10) ?? null,
    genres: genres.map(x => x.genre), countries: countries.map(x => x.country),
    trailerAvailable: !!publicId(trailer, 'TRAILER'), posterId: publicId(poster, 'POSTER'), backdropId: publicId(backdrop, 'BACKDROP'),
  }
}

export const episodeSelect = {
  _count: { select: { sources: { where: { ...readySource, type: 'MP4' } } } },
  id: true, number: true, title: true, synopsis: true, durationSeconds: true, airDate: true, thumbnail: artwork,
} as const
export function episodeInfo(row: Prisma.EpisodeGetPayload<{ select: typeof episodeSelect }>) {
  const { thumbnail, airDate, _count, ...episode } = row
  return { ...episode, ...availability(_count.sources > 0), thumbnailId: publicId(thumbnail, 'THUMBNAIL'), airDate: airDate?.toISOString().slice(0, 10) ?? null }
}
export const seasonSelect = {
  id: true, title: true, number: true,
  episodes: { where: visible, select: episodeSelect, orderBy: { number: 'asc' } },
} as const

@Injectable()
export class PublicMovies {
  constructor(private readonly store: CatalogStore) {}

  list(query: Browse, feed: Feed, slug?: string, personal?: Personal) {
    if (feed === 'suggestions' && !query.q) throw new BadRequestException()
    return this.store.db.$transaction(async tx => {
      const source = slug ? required(await tx.movie.findFirst({ where: { ...visible, slug }, select: { id: true } })) : undefined
      const statement = ranking(query, feed, source?.id, personal)
      const [count] = await tx.$queryRaw<{total: bigint}[]>(statement.count)
      const rows = await tx.$queryRaw<Rank[]>(statement.rows)
      const movies = await tx.movie.findMany({
        where: { ...visible, id: { in: rows.map(r => r.id) } }, select: card,
      })
      const demos = new Set((await demoEpisodes(tx, movies.map(m => m.id))).map(e => e.season.movieId))
      const lookup = new Map(movies.map(movie => [movie.id, movie]))
      const items = rows.map(row => {
        const movie = serialize(required(lookup.get(row.id) ?? null))
        return {
          ...movie, demoPlayable: demos.has(movie.id), views: Number(row.views), ratingCount: Number(row.votes),
          ratingAverage: row.average === null ? null : Number(row.average),
        }
      })
      return pageOf(items, Number(count.total), query)
    }, { isolationLevel: 'RepeatableRead' })
  }

  detail(slug: string) {
    return this.store.db.$transaction(async tx => {
      const row = required(await tx.movie.findFirst({
        where: { ...visible, slug },
        select: {
          ...card, synopsis: true, imdbId: true, imdbScore: true,
          credits: {
            where: { person: { deletedAt: null } },
            orderBy: [{ position: 'asc' }, { personId: 'asc' }, { role: 'asc' }, { characterName: 'asc' }],
            select: { role: true, characterName: true, position: true, person: { select: { id: true, name: true, image: artwork } } },
          },
          seasons: { where: visible, select: seasonSelect, orderBy: { number: 'asc' } },
        },
      }))
      const { trailer, imdbScore, imdbId, credits, seasons, synopsis, ...base } = row
      const ratings = await tx.rating.aggregate({ where: { movieId: row.id, deletedAt: null }, _avg: { score: true }, _count: true })
      const demos = new Set((await demoEpisodes(tx, [row.id])).map(e => e.id))
      const episodes = seasons.map(season => ({ ...season, episodes: season.episodes.map(e =>
        ({ ...episodeInfo(e), demoPlayable: demos.has(e.id) })) }))
      return {
        ...serialize({ ...base, trailer }), demoPlayable: demos.size > 0, synopsis, trailerId: publicId(trailer, 'TRAILER'),
        imdbId, imdbScore: imdbId && imdbScore !== null ? Number(imdbScore) : null,
        ratingCount: ratings._count, ratingAverage: ratings._avg.score,
        credits: credits.map(({ person, ...credit }) => ({
          ...credit, person: { id: person.id, name: person.name, imageId: publicId(person.image, 'PORTRAIT') },
        })),
        seasons: row.kind === 'TV_SERIES' ? episodes : [],
        feature: row.kind === 'MOVIE' ? episodes[0]?.episodes[0] ?? null : null,
      }
    }, { isolationLevel: 'RepeatableRead' })
  }
}
