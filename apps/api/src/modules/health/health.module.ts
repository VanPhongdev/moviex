import { Controller, Get, Header, Module } from '@nestjs/common'
import { ApiOkResponse, ApiProperty, ApiTags } from '@nestjs/swagger'

class HealthDto {
  @ApiProperty({ enum: ['ok'] })
  status = 'ok' as const
}

@ApiTags('health')
@Controller('health')
class HealthController {
  @Get()
  @Header('Cache-Control', 'no-store')
  @ApiOkResponse({ type: HealthDto, description: 'Chỉ kiểm tra tiến trình HTTP' })
  check(): HealthDto {
    return new HealthDto()
  }
}

@Module({ controllers: [HealthController] })
export class HealthModule {}
