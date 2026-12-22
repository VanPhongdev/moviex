import { z } from 'zod'
import { readySource } from '../catalog/media.js'
import { visible, type Tx } from '../catalog/store.js'

const id = z.string().regex(/^[A-Za-z0-9_-]{1,36}$/)
const rights = z.array(z.strictObject({
  episodeId: id,
  assetId: id,
  checksum: z.string().regex(/^[a-f0-9]{64}$/),
  expires: z.iso.datetime(),
  license: z.string().trim().min(1).max(160),
  subtitles: z.array(z.strictObject({ id, assetId: id })).max(32),
})).max(100)

export function demoRights() {
  try {
    const entries = rights.parse(JSON.parse(process.env.DEMO_RIGHTS_JSON || '[]'))
    if (new Set(entries.map(row => row.episodeId)).size !== entries.length) return []
    return entries.filter(row => Date.parse(row.expires) > Date.now())
  } catch {
    return []
  }
}

export async function demoEpisodes(tx: Tx, movieIds: string[]) {
  const allowed = demoRights()
  if (!allowed.length || !movieIds.length) return []
  const rows = await tx.episode.findMany({
    where: {
      ...visible, id: { in: allowed.map(r => r.episodeId) },
      season: { ...visible, movie: { ...visible, id: { in: movieIds } } },
    },
    select: {
      id: true, season: { select: { movieId: true } },
      sources: { where: readySource, select: { type: true, assetId: true, asset: { select: { checksum: true } } } },
    },
  })
  return rows.filter(row => {
    const rule = allowed.find(r => r.episodeId === row.id)
    return rule && row.sources.every(s => s.assetId === rule.assetId && s.asset.checksum === rule.checksum)
      && row.sources.some(s => s.type === 'MP4') && row.sources.some(s => s.type === 'HLS_MASTER')
  })
}
