import { BadRequestException, ConflictException, Injectable } from '@nestjs/common'
import type { Principal } from '../../auth/policy.js'
import { AdminPage, type MovieInput, type EditMovie } from '../catalog.dto.js'
import { CatalogStore, checkPatch, date, pageOf, paging, required, type Tx } from '../store.js'
import { checkAsset } from '../media.js'
import { release } from '../../activity/events.js'

const reserved = new Set(['featured', 'trending', 'latest', 'search', 'suggestions'])
const preview = {
  genres: true, countries: true, credits: { orderBy: { position: 'asc' } },
  seasons: { orderBy: { number: 'asc' }, include: { episodes: { orderBy: { number: 'asc' } } } },
} as const

async function relationships(tx: Tx, movieId: string, input: EditMovie) {
  const { genreIds, countryIds, credits } = input
  if (genreIds) {
    if (await tx.genre.count({ where: { id: { in: genreIds }, deletedAt: null } }) !== genreIds.length) {
      throw new BadRequestException()
    }
    await tx.movieGenre.deleteMany({ where: { movieId } })
    if (genreIds.length) await tx.movieGenre.createMany({ data: genreIds.map(genreId => ({ movieId, genreId })) })
  }
  if (countryIds) {
    if (await tx.country.count({ where: { id: { in: countryIds }, deletedAt: null } }) !== countryIds.length) {
      throw new BadRequestException()
    }
    await tx.movieCountry.deleteMany({ where: { movieId } })
    if (countryIds.length) await tx.movieCountry.createMany({ data: countryIds.map(countryId => ({ movieId, countryId })) })
  }
  if (credits) {
    const ids = [...new Set(credits.map(c => c.personId))]
    if (await tx.person.count({ where: { id: { in: ids }, deletedAt: null } }) !== ids.length) throw new BadRequestException()
    await tx.credit.deleteMany({ where: { movieId } })
    if (credits.length) await tx.credit.createMany({ data: credits.map((credit, index) => ({
      movieId, personId: credit.personId, role: credit.role,
      characterName: credit.characterName ?? '', position: credit.position ?? index,
    })) })
  }
}

async function validate(tx: Tx, input: EditMovie, old?: { releaseYear: number, releaseDate: Date | null }) {
  const release = input.releaseDate === undefined ? old?.releaseDate : date(input.releaseDate)
  if (release && release.getUTCFullYear() !== (input.releaseYear ?? old?.releaseYear)) throw new BadRequestException()
  await checkAsset(tx, input.posterId, 'POSTER')
  await checkAsset(tx, input.backdropId, 'BACKDROP')
  await checkAsset(tx, input.trailerId, 'TRAILER')
}

@Injectable()
export class MovieAdmin {
  constructor(private readonly store: CatalogStore) {}

  async list(query: AdminPage) {
    const { q, filter, ids } = query
    const where: import('../../../generated/prisma/client.js').Prisma.MovieWhereInput = {
      id: ids ? { in: ids.split(',') } : undefined,
      deletedAt: filter === 'deleted' ? { not: null } : filter ? null : undefined,
      kind: filter === 'MOVIE' || filter === 'TV_SERIES' ? filter : undefined,
      publishState: filter === 'DRAFT' || filter === 'PUBLISHED' ? filter : undefined,
      OR: q ? [{ id: { contains: q } }, { title: { contains: q } }, { originalTitle: { contains: q } }, { slug: { contains: q } }] : undefined,
    }
    const db = this.store.db
    const [rows, total] = await db.$transaction([
      db.movie.findMany({ where, ...paging(query), orderBy: [{ updatedAt: 'desc' }, { id: 'desc' }] }),
      db.movie.count({ where }),
    ])
    return pageOf(rows, total, query)
  }

  async get(id: string) {
    return required(await this.store.db.movie.findUnique({ where: { id }, include: preview }))
  }

  create(actor: Principal, input: MovieInput) {
    return this.store.write(actor, 'Movie', 'create', async tx => {
      if (reserved.has(input.slug)) throw new BadRequestException()
      await validate(tx, input)
      const { genreIds, countryIds, credits, releaseDate, ...data } = input
      const movie = await tx.movie.create({ data: {
        ...data, releaseDate: date(releaseDate),
        seasons: input.kind === 'MOVIE' ? { create: {
          number: 0, title: 'Phim lẻ', episodes: { create: {
            number: 0, title: input.title, durationSeconds: input.durationSeconds,
          } },
        } } : undefined,
      } })
      await relationships(tx, movie.id, { genreIds, countryIds, credits })
      return tx.movie.findUniqueOrThrow({ where: { id: movie.id }, include: preview })
    })
  }

  edit(actor: Principal, id: string, input: EditMovie) {
    checkPatch(input)
    return this.store.modify(actor, 'Movie', 'update', id, async tx => {
      const movie = required(await tx.movie.findFirst({ where: { id, deletedAt: null } }))
      await validate(tx, input, movie)
      if (movie.kind === 'MOVIE' && input.durationSeconds !== undefined && await tx.videoSource.count({
        where: { episode: { season: { movieId: id } }, state: 'READY', deletedAt: null },
      })) throw new ConflictException()
      const { genreIds, countryIds, credits, releaseDate, ...data } = input
      await relationships(tx, id, { genreIds, countryIds, credits })
      if (movie.kind === 'MOVIE' && (input.title !== undefined || input.durationSeconds !== undefined)) {
        const changed = await tx.episode.updateMany({
          where: { season: { movieId: id, number: 0 }, number: 0, deletedAt: null },
          data: { title: input.title, durationSeconds: input.durationSeconds },
        })
        if (changed.count !== 1) throw new ConflictException()
      }
      return tx.movie.update({ where: { id }, data: { ...data, releaseDate: date(releaseDate) }, include: preview })
    })
  }

  state(actor: Principal, id: string, action: 'publish' | 'unpublish' | 'delete' | 'restore') {
    return this.store.modify(actor, 'Movie', action, id, async tx => {
      const movie = required(await tx.movie.findUnique({ where: { id } }))
      if (Boolean(movie.deletedAt) !== (action === 'restore')) throw new ConflictException()
      const publish = action === 'publish'
      if (publish && movie.kind === 'MOVIE') {
        const feature = await tx.episode.count({ where: {
          number: 0, deletedAt: null, season: { movieId: id, number: 0, deletedAt: null },
        } })
        if (feature !== 1) throw new ConflictException()
      }
      if (!publish) await tx.banner.updateMany({ where: { movieId: id, enabled: true }, data: { enabled: false } })
      const updated = await tx.movie.update({ where: { id }, data: {
        publishState: publish ? 'PUBLISHED' : 'DRAFT',
        publishedAt: publish ? movie.publishedAt ?? new Date() : null,
        deletedAt: action === 'delete' ? new Date() : null,
      } })
      if (publish && movie.publishState !== 'PUBLISHED') await release(tx, movie.id)
      return updated
    })
  }
}
