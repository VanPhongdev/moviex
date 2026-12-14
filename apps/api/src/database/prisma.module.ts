import { Injectable, Logger, Module, OnModuleDestroy, OnModuleInit, ServiceUnavailableException } from '@nestjs/common'
import { ConfigService } from '@nestjs/config'
import { createClient } from './client.js'

@Injectable()
export class PrismaService implements OnModuleInit, OnModuleDestroy {
  readonly client

  constructor(config: ConfigService) {
    const test = process.env.NODE_ENV === 'test'
    this.client = createClient(config.get(test ? 'TEST_DATABASE_URL' : 'DATABASE_URL'), test ? 'test' : 'dev')
  }

  async onModuleInit() {
    try {
      await this.client.$connect()
    } catch {
      Logger.warn('Chưa kết nối được MySQL. Kiểm tra /api/v1/health/ready.', 'Prisma')
    }
  }

  async checkReadiness() {
    try {
      await this.client.systemSetting.findFirst({ select: { key: true } })
    } catch {
      throw new ServiceUnavailableException()
    }
  }

  async onModuleDestroy() {
    await this.client.$disconnect()
  }
}

@Module({ providers: [PrismaService], exports: [PrismaService] })
export class PrismaModule {}
