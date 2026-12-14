import { Injectable, ServiceUnavailableException } from '@nestjs/common'
import { ConfigService } from '@nestjs/config'
import { createCipheriv, createDecipheriv, createHash, randomBytes, randomUUID } from 'node:crypto'
import { mkdir, writeFile } from 'node:fs/promises'
import { resolve } from 'node:path'

export type MailKind = 'verify-email' | 'reset-password'
export interface Letter {
  to: string
  subject: string
  link: string
}

const key = (secret: string) => createHash('sha256').update(secret).digest()

export function readLetter(file: Buffer, secret: string): Letter {
  const decipher = createDecipheriv('aes-256-gcm', key(secret), file.subarray(0, 12))
  decipher.setAuthTag(file.subarray(12, 28))
  return JSON.parse(Buffer.concat([decipher.update(file.subarray(28)), decipher.final()]).toString('utf8'))
}

@Injectable()
export class DevOutbox {
  constructor(private readonly config: ConfigService) {}

  protected directory() {
    return resolve('../../storage/dev-mail')
  }

  async send(to: string, kind: MailKind, token: string) {
    const subject = kind === 'verify-email' ? 'Xác minh tài khoản MovieX' : 'Đặt lại mật khẩu MovieX'
    await this.deliver({
      to, subject,
      link: this.config.getOrThrow<string>('WEB_ORIGIN') + '/' + kind + '#token=' + token,
    })
  }

  async deliver(message: Letter) {
    try {
      const dir = this.directory()
      await mkdir(dir, { recursive: true, mode: 0o700 })
      const nonce = randomBytes(12)
      const cipher = createCipheriv('aes-256-gcm', key(this.config.getOrThrow('OUTBOX_SECRET')), nonce)
      const data = Buffer.concat([cipher.update(JSON.stringify(message)), cipher.final()])
      await writeFile(resolve(dir, randomUUID() + '.mail'), Buffer.concat([nonce, cipher.getAuthTag(), data]),
        { mode: 0o600, flag: 'wx' })
    } catch {
      throw new ServiceUnavailableException()
    }
  }
}
