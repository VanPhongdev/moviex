import { applyDecorators, UseGuards } from '@nestjs/common'
import { Throttle, ThrottlerGuard } from '@nestjs/throttler'
import { ApiBearerAuth, ApiProperty, ApiPropertyOptional, ApiResponse, ApiTags } from '@nestjs/swagger'
import { Transform } from 'class-transformer'
import { ArrayMaxSize, ArrayMinSize, IsArray, IsEnum, IsIn, IsInt, IsString, Length, Matches, Max, Min, ValidateIf } from 'class-validator'
import { Kind, ReportType } from '../../generated/prisma/client.js'
import { HttpErrorDto } from '../auth/auth.dto.js'
import { Roles } from '../auth/policy.js'
import { Page, Search } from '../catalog/catalog.dto.js'

export const member = () => applyDecorators(Roles('USER', 'ADMIN'), ApiBearerAuth(), ApiTags('activity'),
  ...[400, 401, 403, 404, 409, 429].map(status => ApiResponse({ status, type: HttpErrorDto })))
export const limit = (count = 12) => applyDecorators(UseGuards(ThrottlerGuard), Throttle({ default: {
  ttl: 60000, limit: count, getTracker: req => req.user.id,
} }))

const optional = () => ValidateIf((_o, v) => v !== undefined)
const plain = () => applyDecorators(ApiProperty({ minLength: 1, maxLength: 1500 }),
  Transform(({ value }) => typeof value === 'string' ? value.trim() : value),
  IsString(), Length(1, 1500), Matches(/^[^<>\p{Cf}\x00-\x08\x0B\x0C\x0E-\x1F\x7F]+$/u))

export class Progress {
  @ApiProperty({ example: 3, minimum: 0 }) @IsInt() @Min(0) @Max(86400) seconds!: number
  @ApiProperty({ example: 0, description: 'Phiên bản nhận từ GET history/:episodeId' })
  @IsInt() @Min(0) @Max(4294967295) revision!: number
}
export class ResumeDto extends Progress {
  @ApiProperty() episodeId!: string
  @ApiProperty() durationSeconds!: number
  @ApiProperty() percent!: number
  @ApiProperty() completed!: boolean
  @ApiProperty() resumeSeconds!: number
  @ApiProperty({ type: String, format: 'date-time', nullable: true }) lastWatchedAt!: string | null
}
export class RatingDto {
  @ApiProperty({ type: Number, nullable: true }) score!: number | null
  @ApiProperty() ratingCount!: number
  @ApiProperty({ type: Number, nullable: true }) ratingAverage!: number | null
}
export class BookmarkBatch {
  @ApiProperty({ type: [String], minItems: 1, maxItems: 50 })
  @IsArray() @ArrayMinSize(1) @ArrayMaxSize(50) @Matches(/^[A-Za-z0-9_-]{1,36}$/, { each: true })
  movieIds!: string[]
}
export class BookmarkState {
  @ApiProperty() movieId!: string
  @ApiProperty() saved!: boolean
}
export class BookmarkStates {
  @ApiProperty({ type: [BookmarkState] }) items!: BookmarkState[]
}
export class BookmarkDto {
  @ApiProperty() bookmarked!: boolean
}
export class HistoryQuery extends Search {
  @ApiPropertyOptional() @optional() @Matches(/^[a-zA-Z0-9_-]{1,36}$/) movieId?: string
  @ApiPropertyOptional({ enum: Kind }) @optional() @IsEnum(Kind) kind?: Kind
  @ApiPropertyOptional({ enum: ['completed', 'unfinished'] }) @optional()
  @IsIn(['completed', 'unfinished']) status?: string
  @ApiPropertyOptional({ enum: ['recent', 'oldest'] }) @optional() @IsIn(['recent', 'oldest']) sort?: string
}
export class Score {
  @ApiProperty({ minimum: 1, maximum: 10 }) @IsInt() @Min(1) @Max(10) score!: number
}
export class OwnComments extends Page {
  @ApiPropertyOptional({ description: 'Các ID bình luận đang hiển thị, tối đa 100' })
  @optional() @Matches(/^[a-zA-Z0-9_-]{1,36}(,[a-zA-Z0-9_-]{1,36}){0,99}$/) ids?: string
}
export class EditComment {
  @plain() body!: string
}
export class NewComment extends EditComment {
  @ApiPropertyOptional() @optional() @Matches(/^[a-zA-Z0-9_-]{1,36}$/) parentId?: string
}
export class Report {
  @ApiProperty({ enum: ['movie', 'comment'] }) @IsIn(['movie', 'comment']) target!: 'movie' | 'comment'
  @ApiProperty() @Matches(/^[a-zA-Z0-9_-]{1,36}$/) targetId!: string
  @ApiProperty({ enum: ReportType }) @IsEnum(ReportType) type!: ReportType
  @plain() description!: string
}
