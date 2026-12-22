import { z } from 'zod'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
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

export const localGrantFile = resolve('../../storage/open-films/grants.json')
export type DemoGrant = z.infer<typeof rights>[number]

export function localGrants(): DemoGrant[] {
  if (process.env.NODE_ENV && process.env.NODE_ENV !== 'development') return []
  try {
    return rights.parse(JSON.parse(readFileSync(localGrantFile, 'utf8')))
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return []
    throw error
  }
}

export function demoRights() {
  try {
    const entries = rights.parse(JSON.parse(process.env.DEMO_RIGHTS_JSON || '[]'))
    entries.push(...localGrants().filter(rule => !entries.some(entry => entry.episodeId === rule.episodeId)))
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
