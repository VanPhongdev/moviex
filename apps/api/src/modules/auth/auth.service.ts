import { BadRequestException, ConflictException, Injectable, Logger, ServiceUnavailableException, UnauthorizedException } from '@nestjs/common'
import { ConfigService } from '@nestjs/config'
import { JwtService } from '@nestjs/jwt'
import bcrypt from 'bcrypt'
import { createHash, createHmac, randomBytes, randomUUID } from 'node:crypto'
import { setTimeout as delay } from 'node:timers/promises'
import { PrismaService } from '../../database/prisma.module.js'
import type { Prisma, Role } from '../../generated/prisma/client.js'
import type { ChangeDto, LoginDto, RegisterDto } from './auth.dto.js'
import { DevOutbox, type MailKind } from './outbox.js'
import { lifetime } from './policy.js'

type Tx = Prisma.TransactionClient
const randomToken = () => randomBytes(32).toString('base64url')
const digest = (token: string) => createHash('sha256').update(token).digest('hex')
const active = { state: 'ACTIVE', deletedAt: null, lockedAt: null } as const
const verified = { ...active, verifiedAt: { not: null } }
const sessionDuration = 30 * 86400000
const accepted = { message: 'Nếu tài khoản phù hợp, hãy kiểm tra hộp thư local.' }

// All session and credential changes acquire the same account lock first.
async function lockAccount(tx: Tx, id: string) {
  await tx.$queryRaw`SELECT id FROM \`User\` WHERE id = ${id} FOR UPDATE`
}

@Injectable()
export class AuthService {
  private readonly fallback = bcrypt.hash(randomToken(), 12)

  constructor(
    private readonly db: PrismaService,
    private readonly mail: DevOutbox,
    private readonly jwt: JwtService,
    private readonly config: ConfigService,
  ) {}

  private refreshHash(token: string) {
    return createHmac('sha256', this.config.getOrThrow<string>('AUTH_REFRESH_SECRET')).update(token).digest('hex')
  }

  async register(input: RegisterDto) {
    const passwordHash = await bcrypt.hash(input.password, 12)
    try {
      return await this.db.client.$transaction(async tx => {
        const user = await tx.user.create({ data: {
          email: input.email, displayName: input.displayName, passwordHash,
        } })
        await this.issueLetter(tx, user, 'verify-email')
        return accepted
      })
    } catch (error) {
      if (error instanceof Error && 'code' in error && error.code === 'P2002') throw new ConflictException()
      throw error
    }
  }

  private async issueLetter(tx: Tx, user: { id: string, email: string }, kind: MailKind) {
    const token = randomToken()
    const reset = kind === 'reset-password'
    const data = {
      userId: user.id, tokenHash: digest(token),
      expiresAt: new Date(Date.now() + (reset ? 15 : 60) * 60000),
    }
    const where = { userId: user.id, usedAt: null }
    const invalidate = { where, data: { usedAt: new Date() } }
    if (reset) {
      await tx.passwordResetToken.updateMany(invalidate)
      await tx.passwordResetToken.create({ data })
    } else {
      await tx.emailVerificationToken.updateMany(invalidate)
      await tx.emailVerificationToken.create({ data })
    }
    await this.mail.send(user.email, kind, token)
  }

  async requestLetter(email: string, kind: MailKind) {
    // Keep both the response and its minimum duration independent of email lookup.
    const minimum = delay(250)
    try {
      await this.sendIfEligible(email, kind)
    } catch (error) {
      if (!(error instanceof ServiceUnavailableException)) throw error
      Logger.error('Không ghi được thư local. Kiểm tra thư mục storage/dev-mail.', 'DevOutbox')
    }
    await minimum
    return accepted
  }

  private async sendIfEligible(email: string, kind: MailKind) {
    const owner = await this.db.client.user.findUnique({ where: { email }, select: { id: true } })
    if (owner) {
      await this.db.client.$transaction(async tx => {
        await lockAccount(tx, owner.id)
        const reset = kind === 'reset-password'
        const user = await tx.user.findFirst({ where: {
          id: owner.id, ...active, verifiedAt: reset ? { not: null } : null,
        } })
        if (!user) return
        const where = { userId: owner.id, createdAt: { gt: new Date(Date.now() - 60000) } }
        const recent = reset ? await tx.passwordResetToken.findFirst({ where })
          : await tx.emailVerificationToken.findFirst({ where })
        if (!recent) await this.issueLetter(tx, user, kind)
      })
    }
  }

  async consume(token: string, newPassword?: string) {
    const reset = newPassword !== undefined
    const where = { tokenHash: digest(token) }
    const db = this.db.client
    const record = reset ? await db.passwordResetToken.findUnique({ where })
      : await db.emailVerificationToken.findUnique({ where })
    if (!record || record.usedAt || record.expiresAt <= new Date()) throw new BadRequestException()
    const hash = reset ? await bcrypt.hash(newPassword, 12) : undefined
    await db.$transaction(async tx => {
      const id = record.userId
      await lockAccount(tx, id)
      const claim = {
        where: { ...where, usedAt: null, expiresAt: { gt: new Date() } }, data: { usedAt: new Date() },
      }
      const changed = reset ? await tx.passwordResetToken.updateMany(claim)
        : await tx.emailVerificationToken.updateMany(claim)
      if (changed.count !== 1) throw new BadRequestException()
      const result = await tx.user.updateMany({
        where: { id, ...active, verifiedAt: reset ? { not: null } : null },
        data: reset ? { passwordHash: hash } : { verifiedAt: new Date() },
      })
      if (!result.count) throw new BadRequestException()
      if (reset) await this.invalidateCredentials(tx, id)
    })
  }

  private async invalidateCredentials(tx: Tx, userId: string) {
    await tx.passwordResetToken.updateMany({ where: { userId, usedAt: null }, data: { usedAt: new Date() } })
    await tx.refreshSession.updateMany({ where: { userId, revokedAt: null }, data: { revokedAt: new Date() } })
  }

  async changePassword(id: string, input: ChangeDto) {
    const user = await this.db.client.user.findFirst({ where: { id, ...verified } })
    if (!user || !await bcrypt.compare(input.currentPassword, user.passwordHash)) throw new UnauthorizedException()
    const passwordHash = await bcrypt.hash(input.newPassword, 12)
    await this.db.client.$transaction(async tx => {
      await lockAccount(tx, id)
      const result = await tx.user.updateMany({
        where: { id, ...verified, passwordHash: user.passwordHash }, data: { passwordHash },
      })
      if (!result.count) throw new UnauthorizedException()
      await this.invalidateCredentials(tx, id)
    })
  }

  async login(input: LoginDto) {
    const user = await this.db.client.user.findUnique({ where: { email: input.email } })
    const correct = await bcrypt.compare(input.password, user?.passwordHash ?? await this.fallback)
    if (!correct || !user) throw new UnauthorizedException()
    return this.db.client.$transaction(async tx => {
      await lockAccount(tx, user.id)
      const current = await tx.user.findFirst({ where: { id: user.id, ...verified } })
      if (!current || user.passwordHash !== current.passwordHash) throw new UnauthorizedException()
      return this.issueSession(tx, current, randomUUID(), new Date(Date.now() + sessionDuration))
    })
  }

  private async issueSession(tx: Tx, user: { id: string, role: Role }, familyId: string, expiresAt: Date) {
    const refresh = randomToken()
    const row = await tx.refreshSession.create({ data: {
      userId: user.id, familyId, expiresAt, tokenHash: this.refreshHash(refresh), lastUsedAt: new Date(),
    } })
    const accessToken = await this.jwt.signAsync({ sub: user.id, sid: row.id, role: user.role })
    return { refresh, expiresAt, body: { accessToken, expiresIn: lifetime } }
  }

  async rotate(token: string) {
    const where = { tokenHash: this.refreshHash(token) }
    const owner = await this.db.client.refreshSession.findUnique({ where, select: { userId: true } })
    if (!owner) throw new UnauthorizedException()
    const next = await this.db.client.$transaction(async tx => {
      await lockAccount(tx, owner.userId)
      const row = await tx.refreshSession.findUnique({ where })
      if (!row || row.revokedAt || row.expiresAt <= new Date()) return null
      if (row.rotatedAt) {
        // Commit the revocation before returning a 401 to the caller.
        await tx.refreshSession.updateMany({
          where: { userId: row.userId, familyId: row.familyId, revokedAt: null },
          data: { revokedAt: new Date() },
        })
        return null
      }
      const user = await tx.user.findFirst({ where: { id: row.userId, ...verified } })
      if (!user) return null
      await tx.refreshSession.update({ where, data: { rotatedAt: new Date() } })
      return this.issueSession(tx, user, row.familyId, row.expiresAt)
    })
    if (!next) throw new UnauthorizedException()
    return next
  }

  async logout(token: string) {
    const row = await this.db.client.refreshSession.findUnique({
      where: { tokenHash: this.refreshHash(token) }, select: { userId: true, familyId: true },
    })
    if (row) await this.revoke(row.userId, row.familyId)
  }

  async revoke(userId: string, familyId?: string) {
    return this.db.client.$transaction(async tx => {
      await lockAccount(tx, userId)
      return tx.refreshSession.updateMany({
        where: { userId, familyId, revokedAt: null }, data: { revokedAt: new Date() },
      })
    })
  }
}
