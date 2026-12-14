import { applyDecorators, HttpCode } from '@nestjs/common'
import { ApiBearerAuth, ApiOkResponse, ApiResponse, ApiTags } from '@nestjs/swagger'
import { Roles } from '../auth/policy.js'
import { HttpErrorDto } from '../auth/auth.dto.js'
import { Public, Viewing } from '../auth/policy.js'

const errors = (...codes: number[]) => codes.map(status => ApiResponse({ status, type: HttpErrorDto }))

export const Admin = (tag: string) => applyDecorators(
  Roles('ADMIN'), ApiBearerAuth(), ApiTags('admin/' + tag), ...errors(400, 401, 403, 404, 409),
)
export const Catalog = (tag: string) => applyDecorators(Public(), Viewing(), ApiTags(tag), ...errors(400, 404, 503))

export const Paginated = (description: string) => ApiOkResponse({
  description,
  schema: {
    type: 'object', required: ['items', 'page', 'limit', 'total', 'totalPages'],
    properties: {
      items: { type: 'array', items: { type: 'object' } },
      page: { type: 'integer', example: 1 }, limit: { type: 'integer', example: 20 },
      total: { type: 'integer' }, totalPages: { type: 'integer' },
    },
  },
})

export const Updated = () => applyDecorators(HttpCode(200), ApiOkResponse({ description: 'Bản ghi sau thay đổi' }))
