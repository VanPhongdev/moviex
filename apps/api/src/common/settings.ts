import { ServiceUnavailableException } from '@nestjs/common'
import { z } from 'zod'
import type { Tx } from '../modules/catalog/store.js'

const asset = z.string().regex(/^[a-zA-Z0-9_-]{1,36}$/).nullable()
const text = (max: number) => z.string().trim().min(1).max(max).regex(/^[^<>\u0000]+$/)
export const video = z.strictObject({
  maxUploadMiB: z.number().int().min(1).max(1024),
  maxDurationSeconds: z.number().int().min(1).max(10800),
  autoplayNext: z.boolean(),
})
export const settings = z.strictObject({
  SITE_NAME: text(100), CONTACT_EMAIL: z.email().max(254), TERMS: text(20000), PRIVACY: text(20000),
  LOGO: asset, FAVICON: asset, VIDEO: video, COMMENTS_ENABLED: z.boolean(), MAINTENANCE: z.boolean(),
}).partial()

export async function available(db: Tx) {
  if ((await db.systemSetting.findUnique({ where: { key: 'MAINTENANCE' } }))?.value === true) {
    throw new ServiceUnavailableException('Đang bảo trì')
  }
}

export async function readSettings(db: Tx) {
  const output: z.infer<typeof settings> = { SITE_NAME: 'MovieX', MAINTENANCE: false, COMMENTS_ENABLED: true,
    VIDEO: { maxUploadMiB: 1024, maxDurationSeconds: 10800, autoplayNext: false } }
  for (const { key, value } of await db.systemSetting.findMany()) {
    const parsed = settings.safeParse({ [key]: value })
    if (parsed.success) Object.assign(output, parsed.data)
  }
  return output
}
