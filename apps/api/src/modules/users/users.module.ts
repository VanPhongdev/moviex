import { Body, Controller, Delete, Get, HttpCode, Module, Param, ParseUUIDPipe, Patch, Put } from '@nestjs/common'
import { ApiBearerAuth, ApiNoContentResponse, ApiOkResponse, ApiResponse, ApiTags } from '@nestjs/swagger'
import { PrismaModule } from '../../database/prisma.module.js'
import { AuthModule } from '../auth/auth.module.js'
import { HttpErrorDto, NameDto } from '../auth/auth.dto.js'
import { Current, Roles, type Principal } from '../auth/policy.js'
import { AvatarDto, PreferencesDto, ProfileDto, SessionDto } from './users.dto.js'
import { UsersService } from './users.service.js'

@ApiTags('users')
@ApiBearerAuth()
@ApiResponse({ status: 401, type: HttpErrorDto })
@ApiResponse({ status: 400, type: HttpErrorDto })
@ApiResponse({ status: 403, type: HttpErrorDto })
@Roles('USER', 'ADMIN')
@Controller('users/me')
class UsersController {
  constructor(private readonly users: UsersService) {}

  @Get() @ApiOkResponse({ type: ProfileDto })
  profile(@Current() user: Principal) {
    return this.users.profile(user.id)
  }

  @Patch() @ApiOkResponse({ type: ProfileDto })
  rename(@Current() user: Principal, @Body() input: NameDto) {
    return this.users.rename(user.id, input.displayName)
  }

  @Put('avatar') @ApiOkResponse({ type: ProfileDto })
  avatar(@Current() user: Principal, @Body() input: AvatarDto) {
    return this.users.avatar(user.id, input.avatar)
  }

  @Patch('preferences') @ApiOkResponse({ type: PreferencesDto })
  preferences(@Current() user: Principal, @Body() input: PreferencesDto) {
    return this.users.preferences(user.id, input)
  }

  @Get('sessions') @ApiOkResponse({ type: [SessionDto] })
  list(@Current() user: Principal) {
    return this.users.sessions(user)
  }

  @Delete('sessions/:id') @HttpCode(204) @ApiNoContentResponse()
  @ApiResponse({ status: 404, type: HttpErrorDto })
  revoke(@Current() user: Principal, @Param('id', ParseUUIDPipe) id: string) {
    return this.users.revoke(user.id, id)
  }
}

@Module({ imports: [PrismaModule, AuthModule], controllers: [UsersController], providers: [UsersService] })
export class UsersModule {}
