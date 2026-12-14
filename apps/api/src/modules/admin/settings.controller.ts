import { BadRequestException, Body, Controller, Get, Patch } from '@nestjs/common'
import { ApiBody, ApiOkResponse, ApiTags } from '@nestjs/swagger'
import { Current, Public, type Principal } from '../auth/policy.js'
import { Admin } from '../catalog/http.js'
import { AdminStore } from './store.js'
import { readSettings, settings } from '../../common/settings.js'
import { audit } from '../../common/audit.js'
import type { SettingKey } from '../../generated/prisma/client.js'

const example = { SITE_NAME: 'MovieX', COMMENTS_ENABLED: true, MAINTENANCE: false,
  VIDEO: { maxUploadMiB: 512, maxDurationSeconds: 7200, autoplayNext: false } }
const asset = { type: 'string', nullable: true, description: 'ID ảnh công khai READY đúng loại hoặc null để gỡ' }

@Admin('settings')
@Controller('admin/settings')
export class AdminSettings {
  constructor(private readonly store: AdminStore) {}

  @Get() @ApiOkResponse({ schema: { example } })
  get() { return readSettings(this.store.db) }

  @Patch()
  @ApiBody({ schema: { type: 'object', additionalProperties: false, minProperties: 1, example, properties: {
    SITE_NAME: { type: 'string', maxLength: 100 }, CONTACT_EMAIL: { type: 'string', format: 'email' },
    LOGO: asset, FAVICON: asset, COMMENTS_ENABLED: { type: 'boolean' }, MAINTENANCE: { type: 'boolean' },
    TERMS: { type: 'string', maxLength: 20000 }, PRIVACY: { type: 'string', maxLength: 20000 },
    VIDEO: { type: 'object', additionalProperties: false, required: Object.keys(example.VIDEO), properties: {
      maxUploadMiB: { type: 'integer', minimum: 1, maximum: 1024 },
      maxDurationSeconds: { type: 'integer', minimum: 1, maximum: 10800 }, autoplayNext: { type: 'boolean' },
    } },
  } } })
  edit(@Current() actor: Principal, @Body() body: unknown) {
    const parsed = settings.safeParse(body)
    if (!parsed.success || !Object.keys(parsed.data).length) throw new BadRequestException()
    return this.store.write(actor, async tx => {
      for (const key of Object.keys(parsed.data).sort() as SettingKey[]) {
        const value = parsed.data[key]
        if (value === undefined) throw new BadRequestException()
        const before = await tx.systemSetting.findUnique({ where: { key } })
        if (value === null) {
          await tx.systemSetting.deleteMany({ where: { key } })
        } else {
          if (key === 'LOGO' || key === 'FAVICON') {
            const image = await tx.mediaAsset.findFirst({ where: {
              id: String(value), kind: key, deletedAt: null, isPublic: true, state: 'READY', mime: 'image/png',
            }, select: { id: true } })
            if (!image || image.id !== value) throw new BadRequestException()
          }
          await tx.systemSetting.upsert({ where: { key }, create: { key, value }, update: { value } })
        }
        const flags = (v: unknown) => ({ configured: v != null, value: v,
          maxUploadMiB: typeof v === 'object' && v && 'maxUploadMiB' in v ? v.maxUploadMiB : undefined })
        await audit(tx, actor.id, 'setting.update', 'SystemSetting', key, flags(before?.value), flags(value))
      }
      return readSettings(tx)
    })
  }
}

@ApiTags('settings')
@Public()
@Controller('settings')
export class PublicSettings {
  constructor(private readonly store: AdminStore) {}
  @Get('public')
  @ApiOkResponse({ schema: { example: { ...example, VIDEO: { autoplayNext: false } } } })
  async get() {
    const { VIDEO, ...safe } = await readSettings(this.store.db)
    return { ...safe, VIDEO: { autoplayNext: VIDEO?.autoplayNext } }
  }
}
