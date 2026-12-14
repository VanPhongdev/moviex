import { Controller, Get, Header, Module } from '@nestjs/common'
import { ApiOkResponse, ApiProperty, ApiServiceUnavailableResponse, ApiTags } from '@nestjs/swagger'
import { PrismaModule, PrismaService } from '../../database/prisma.module.js'
import { Public } from '../auth/policy.js'

class HealthDto {
  @ApiProperty({ enum: ['ok'] })
  status = 'ok' as const
}

@ApiTags('health')
@Public()
@Controller('health')
class HealthController {
  constructor(private readonly database: PrismaService) {}

  @Get('ready')
  @Header('Cache-Control', 'no-store')
  @ApiOkResponse({ type: HealthDto, description: 'Đọc được bảng SystemSetting' })
  @ApiServiceUnavailableResponse({ description: 'MySQL hoặc schema chưa sẵn sàng' })
  async ready(): Promise<HealthDto> {
    await this.database.checkReadiness()
    return new HealthDto()
  }

  @Get()
  @Header('Cache-Control', 'no-store')
  @ApiOkResponse({ type: HealthDto, description: 'Chỉ kiểm tra tiến trình HTTP' })
  check(): HealthDto {
    return new HealthDto()
  }
}

@Module({ imports: [PrismaModule], controllers: [HealthController] })
export class HealthModule {}
