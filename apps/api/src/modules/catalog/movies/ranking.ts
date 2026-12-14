import { Prisma } from '../../../generated/prisma/client.js'
import type { Browse } from '../catalog.dto.js'

const { sql, join } = Prisma
export type Feed = 'all' | 'featured' | 'latest' | 'trending' | 'suggestions' | 'related'
export type Personal = { userId: string, section: 'bookmarks' | 'recommendations' }
export interface Rank {
  id: string
  views: bigint
  average: Prisma.Decimal | null
  votes: bigint
}

// All user input is bound. EXISTS keeps one row per title even for multiple matching credits.
export function ranking(query: Browse, feed: Feed, relatedTo?: string, personal?: Personal) {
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
  let source = sql`FROM Movie m`
  let priority = Prisma.empty
  if (personal?.section === 'bookmarks') {
    source = sql`FROM Movie m JOIN Bookmark b ON b.movieId=m.id AND b.userId=${personal.userId}`
    if (!query.sort) priority = sql`b.createdAt DESC,`
  }
  if (personal?.section === 'recommendations') {
    const id = personal.userId
    // Aggregate by genre first so that multiple episodes do not drown out other titles.
    source = sql`FROM Movie m LEFT JOIN (
      SELECT candidate.movieId, SUM(affinity.weight) AS points FROM MovieGenre candidate
      JOIN (
        SELECT g.genreId, SUM(signals.weight) AS weight FROM MovieGenre g
        JOIN Movie activeMovie ON activeMovie.id=g.movieId AND activeMovie.deletedAt IS NULL AND activeMovie.publishState='PUBLISHED'
        JOIN (
          SELECT movieId, 2 AS weight FROM Bookmark WHERE userId=${id}
          UNION ALL SELECT movieId, CAST(score AS SIGNED)-5 FROM Rating WHERE userId=${id} AND deletedAt IS NULL
          UNION ALL SELECT DISTINCT s.movieId, 1 FROM WatchHistory h
            JOIN Episode e ON e.id=h.episodeId JOIN Season s ON s.id=e.seasonId
            WHERE h.userId=${id} AND h.seconds>0 AND s.deletedAt IS NULL AND e.deletedAt IS NULL
              AND s.publishState='PUBLISHED' AND e.publishState='PUBLISHED'
        ) signals ON signals.movieId=g.movieId GROUP BY g.genreId
      ) affinity ON candidate.genreId=affinity.genreId GROUP BY candidate.movieId
    ) preference ON preference.movieId=m.id`
    priority = sql`COALESCE(preference.points,0) DESC,`
  }
  const where = sql`${source} WHERE ${join(filters, ' AND ')}`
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
      ${where} ORDER BY ${priority} ${order} m.publishedAt DESC, m.id DESC
      LIMIT ${query.limit} OFFSET ${(query.page - 1) * query.limit}`,
  }
}
