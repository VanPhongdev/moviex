import { ArgumentsHost, Catch, ExceptionFilter, HttpException, Logger } from '@nestjs/common'
import { randomUUID } from 'node:crypto'
import type { NextFunction, Request, Response } from 'express'

const logger = new Logger('HTTP')

export function requestContext(req: Request, res: Response, next: NextFunction) {
  const id = randomUUID()
  res.setHeader('X-Request-Id', id)
  // Chỉ ghi các trường an toàn, bỏ cả URL vì có thể chứa token.
  res.once('finish', () => logger.log(`${id} ${req.method} ${res.statusCode}`))
  next()
}

@Catch()
export class ErrorFilter implements ExceptionFilter {
  catch(error: unknown, host: ArgumentsHost) {
    const response = host.switchToHttp().getResponse<Response>()
    const status = error instanceof HttpException ? error.getStatus() : 500
    const message = status === 404 ? 'Không tìm thấy tài nguyên'
      : status >= 500 ? 'Lỗi máy chủ' : 'Yêu cầu không hợp lệ'
    response.status(status).json({
      code: `HTTP_${status}`, message,
      requestId: response.getHeader('X-Request-Id'),
    })
  }
}
