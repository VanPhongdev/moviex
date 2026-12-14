import { BadRequestException } from '@nestjs/common'
import type { AssetKind, Prisma } from '../../generated/prisma/client.js'

export const artwork = { select: {
  id: true, kind: true, isPublic: true, state: true, deletedAt: true,
} } as const

type Asset = Prisma.MediaAssetGetPayload<typeof artwork>
export function publicId(asset: Asset | null, kind: AssetKind) {
  return asset?.kind === kind && asset.isPublic && !asset.deletedAt && asset.state === 'READY' ? asset.id : null
}

export async function checkAsset(tx: Prisma.TransactionClient, id: string | null | undefined, kind: AssetKind) {
  if (id == null) return
  const row = await tx.mediaAsset.findUnique({ where: { id }, ...artwork })
  if (!publicId(row, kind)) throw new BadRequestException()
}

export const readySource = {
  deletedAt: null, state: 'READY',
  asset: { kind: 'VIDEO', isPublic: false, deletedAt: null, state: 'READY' },
} as const
export function availability(playable: boolean) {
  return { availability: playable ? 'READY' : 'PENDING', playable }
}
