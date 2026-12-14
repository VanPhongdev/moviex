import { applyDecorators, Body, Controller, HttpCode, Post, Req, Res, UnauthorizedException, UseGuards } from '@nestjs/common'
import { ApiBearerAuth, ApiCookieAuth, ApiHeader, ApiResponse, ApiTags } from '@nestjs/swagger'
import { Throttle, ThrottlerGuard } from '@nestjs/throttler'
import { parse } from 'cookie'
import type { Request, Response } from 'express'
import { AccessDto, AcceptedDto, ChangeDto, EmailDto, HttpErrorDto, LoginDto, RegisterDto, ResetDto, TokenDto } from './auth.dto.js'
import { AuthService } from './auth.service.js'
import { CookieOrigin, Current, Public, type Principal } from './policy.js'

const cookie = 'moviex_refresh'
const cookieOptions = { path: '/api/v1/auth', httpOnly: true, sameSite: 'strict', secure: false } as const
const origin = () => applyDecorators(CookieOrigin(), ApiHeader({
  name: 'Origin', required: true, description: 'Phải trùng WEB_ORIGIN, kể cả khi gọi từ công cụ HTTP.',
}))
const noContent = () => applyDecorators(HttpCode(204), ApiResponse({ status: 204, description: 'Thành công' }))
const accepted = () => applyDecorators(HttpCode(202), ApiResponse({ status: 202, type: AcceptedDto }))
const issue = () => applyDecorators(origin(), HttpCode(200), ApiResponse({
  status: 200, type: AccessDto,
  description: 'Set-Cookie moviex_refresh, HttpOnly, SameSite=Strict, Path=/api/v1/auth, HTTP local.',
}))
function setSession(res: Response, result: Awaited<ReturnType<AuthService['login']>>) {
  res.cookie(cookie, result.refresh, { ...cookieOptions, expires: result.expiresAt })
  return result.body
}

@ApiTags('auth')
@ApiResponse({ status: 400, type: HttpErrorDto })
@ApiResponse({ status: 401, type: HttpErrorDto })
@ApiResponse({ status: 403, type: HttpErrorDto })
@ApiResponse({ status: 429, type: HttpErrorDto })
@ApiResponse({ status: 503, type: HttpErrorDto })
@UseGuards(ThrottlerGuard)
@Controller('auth')
export class AuthController {
  constructor(private readonly auth: AuthService) {}

  @Public() @Post('register') @accepted()
  @ApiResponse({ status: 409, type: HttpErrorDto })
  register(@Body() input: RegisterDto) {
    return this.auth.register(input)
  }

  @Public() @Post('verify-email') @noContent()
  verify(@Body() input: TokenDto) {
    return this.auth.consume(input.token)
  }

  @Public() @Post('resend-verification') @accepted()
  resend(@Body() input: EmailDto) {
    return this.auth.requestLetter(input.email, 'verify-email')
  }

  @Public() @Post('forgot-password') @accepted()
  forgot(@Body() input: EmailDto) {
    return this.auth.requestLetter(input.email, 'reset-password')
  }

  @Public() @Post('reset-password') @noContent()
  reset(@Body() input: ResetDto) {
    return this.auth.consume(input.token, input.newPassword)
  }

  @Public() @Post('login') @issue()
  async login(@Body() input: LoginDto, @Res({ passthrough: true }) res: Response) {
    return setSession(res, await this.auth.login(input))
  }

  @Public() @Post('refresh') @issue() @ApiCookieAuth('refresh')
  @Throttle({ default: { limit: 30, ttl: 60000 } })
  async refresh(@Req() req: Request, @Res({ passthrough: true }) res: Response) {
    const token = parse(req.headers.cookie ?? '')[cookie]
    if (!token) throw new UnauthorizedException()
    try {
      return setSession(res, await this.auth.rotate(token))
    } catch (error) {
      if (error instanceof UnauthorizedException) res.clearCookie(cookie, cookieOptions)
      throw error
    }
  }

  @Public() @Post('logout') @origin() @noContent() @ApiCookieAuth('refresh')
  async logout(@Req() req: Request, @Res({ passthrough: true }) res: Response) {
    const token = parse(req.headers.cookie ?? '')[cookie]
    if (token) await this.auth.logout(token)
    res.clearCookie(cookie, cookieOptions)
  }

  @Post('logout-all') @origin() @noContent() @ApiBearerAuth()
  async logoutAll(@Current() user: Principal, @Res({ passthrough: true }) res: Response) {
    await this.auth.revoke(user.id)
    res.clearCookie(cookie, cookieOptions)
  }

  @Post('change-password') @origin() @noContent() @ApiBearerAuth()
  async change(@Current() user: Principal, @Body() input: ChangeDto, @Res({ passthrough: true }) res: Response) {
    await this.auth.changePassword(user.id, input)
    res.clearCookie(cookie, cookieOptions)
  }

  @Public() @Post('bootstrap') @issue() @ApiCookieAuth('refresh')
  @ApiResponse({ status: 204, description: 'Chưa có phiên hoạt động' })
  @Throttle({ default: { limit: 30, ttl: 60000 } })
  async bootstrap(@Req() req: Request, @Res() res: Response) {
    try { res.status(200).json(await this.refresh(req, res)) }
    catch (error) {
      if (!(error instanceof UnauthorizedException)) throw error
      res.status(204).end()
    }
  }
}
