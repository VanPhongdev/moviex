import { Prisma } from '../../../generated/prisma/client.js'
import type { Browse } from '../catalog.dto.js'

const { sql, join } = Prisma
export type Feed = 'all' | 'featured' | 'latest' | 'trending' | 'suggestions' | 'related'
export interface Rank {
  id: string
  views: bigint
  average: Prisma.Decimal | null
  votes: bigint
}

// All user input is bound. EXISTS keeps one row per title even for multiple matching credits.
export function ranking(query: Browse, feed: Feed, relatedTo?: string) {
  const filters = [sql`m.publishState = 'PUBLISHED' AND m.deletedAt IS NULL`]
  if (feed === 'featured') filters.push(sql`m.featured = TRUE`)
  if (relatedTo) filters.push(sql`m.id <> ${relatedTo} AND EXISTS (
    SELECT 1 FROM MovieGenre a JOIN MovieGenre b ON b.genreId = a.genreId
    WHERE a.movieId = m.id AND b.movieId = ${relatedTo})`)
  if (query.kind) filters.push(sql`m.kind = ${query.kind}`)
  if (query.year) filters.push(sql`m.releaseYear = ${query.year}`)
  if (query.releaseStatus) filters.push(sql`m.releaseStatus = ${query.releaseStatus}`)
  if (query.quality) filters.push(sql`m.quality = ${query.quality}`)
  if (query.genre) filters.push(sql`EXISTS (
    SELECT 1 FROM MovieGenre mg JOIN Genre g ON mg.genreId = g.id
    WHERE mg.movieId = m.id AND g.deletedAt IS NULL AND g.slug IN (${join(query.genre.split(','))}))`)
  if (query.country) filters.push(sql`EXISTS (
    SELECT 1 FROM MovieCountry mc JOIN Country c ON mc.countryId = c.id
    WHERE mc.movieId = m.id AND c.deletedAt IS NULL AND c.slug IN (${join(query.country.split(','))}))`)
  if (query.q) {
    const q = query.q
    filters.push(sql`(LOCATE(${q}, m.title) > 0 OR LOCATE(${q}, m.originalTitle) > 0 OR EXISTS (
      SELECT 1 FROM Credit cr JOIN Person p ON p.id = cr.personId
      WHERE cr.movieId = m.id AND p.deletedAt IS NULL AND cr.role IN ('ACTOR','DIRECTOR')
      AND LOCATE(${q}, p.name) > 0))`)
  }
  const where = sql`FROM Movie m WHERE ${join(filters, ' AND ')}`
  const sort = feed === 'trending' ? 'popular' : feed === 'latest' ? 'latest' : query.sort
  const order = sort === 'popular' ? sql`views DESC,` : sort === 'rating' ? sql`average DESC, votes DESC,` : Prisma.empty
  const window = feed === 'trending' ? sql`AND v.createdAt >= UTC_TIMESTAMP() - INTERVAL 7 DAY` : Prisma.empty
  return {
    count: sql`SELECT COUNT(*) AS total ${where}`,
    rows: sql`SELECT m.id,
      (SELECT COUNT(*) FROM Season s JOIN Episode e ON e.seasonId = s.id
       JOIN MovieViewEvent v ON v.episodeId = e.id WHERE s.movieId = m.id ${window}) AS views,
      (SELECT AVG(r.score) FROM Rating r WHERE r.movieId = m.id AND r.deletedAt IS NULL) AS average,
      (SELECT COUNT(*) FROM Rating r WHERE r.movieId = m.id AND r.deletedAt IS NULL) AS votes
      ${where} ORDER BY ${order} m.publishedAt DESC, m.id DESC
      LIMIT ${query.limit} OFFSET ${(query.page - 1) * query.limit}`,
  }
}
