import { BadRequestException } from '@nestjs/common'
import type { AssetKind, MediaState, Prisma } from '../../generated/prisma/client.js'

export interface CatalogAssetPort {
  upload(input: { actorId: string, kind: AssetKind, mime: string, bytes: AsyncIterable<Uint8Array> }):
    Promise<{ id: string, state: MediaState }>
}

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

export const pending = { availability: 'PENDING', playable: false } as const
