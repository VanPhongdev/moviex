import { applyDecorators } from '@nestjs/common'
import { ApiProperty, ApiPropertyOptional, OmitType, PartialType } from '@nestjs/swagger'
import { Transform, Type } from 'class-transformer'
import {
  ArrayMaxSize, ArrayMinSize, ArrayUnique, IsArray, IsBoolean, IsDateString, IsEnum, IsIn, IsInt,
  IsObject, IsOptional, IsString, Length, Matches, Max, MaxLength, Min, ValidateIf, ValidateNested,
} from 'class-validator'
import { CreditRole, Kind, ReleaseStatus } from '../../generated/prisma/client.js'

const defined = () => ValidateIf((_obj, value) => value !== undefined)
const text = (max = 191) => applyDecorators(
  ApiProperty({ minLength: 1, maxLength: max }),
  Transform(({ value }) => typeof value === 'string' ? value.trim() : value),
  IsString(), Length(1, max),
)
const number = (min = 1, max = 100000) => applyDecorators(
  ApiProperty({ minimum: min, maximum: max }), IsInt(), Min(min), Max(max),
)
const id = /^[A-Za-z0-9_-]{1,36}$/
const slug = /^[a-z0-9]+(?:-[a-z0-9]+)*$/
const ref = () => applyDecorators(ApiProperty({ type: String }), Matches(id))
const asset = () => applyDecorators(ApiPropertyOptional({ type: String, nullable: true }), IsOptional(), Matches(id))
const ids = () => applyDecorators(ApiPropertyOptional({ type: [String], maxItems: 50 }),
  defined(), IsArray(), ArrayMaxSize(50), ArrayUnique(), Matches(id, { each: true }))
const day = () => applyDecorators(ApiPropertyOptional({ type: String, format: 'date', nullable: true }),
  IsOptional(), Matches(/^\d{4}-\d\d-\d\d$/), IsDateString({ strict: true }))
const instant = () => applyDecorators(ApiProperty({ type: String, format: 'date-time' }),
  Matches(/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{1,3})?Z$/), IsDateString({ strict: true }))
const yearMax = new Date().getUTCFullYear() + 10
const qualities = ['SD', 'HD', 'FHD', 'UHD', '4K', '480p', '720p', '1080p', '2160p']
const genresFilter = () => applyDecorators(ApiPropertyOptional({ description: 'Slug phân cách bởi dấu phẩy' }),
  defined(), MaxLength(500), Matches(/^[a-z0-9-]+(?:,[a-z0-9-]+){0,19}$/))
const patch = { skipNullProperties: false }

export class Page {
  @ApiPropertyOptional({ minimum: 1, default: 1 }) @Type(() => Number)
  @IsInt() @Min(1) @Max(1000000) page = 1
  @ApiPropertyOptional({ minimum: 1, maximum: 100, default: 20 }) @Type(() => Number)
  @IsInt() @Min(1) @Max(100) limit = 20
}

export class Search extends Page {
  @ApiPropertyOptional() @defined() @text(100) q?: string
}

export class AdminPage extends Search {
  @ApiPropertyOptional() @defined() @Matches(/^[A-Za-z0-9_-]{1,36}(,[A-Za-z0-9_-]{1,36}){0,49}$/)
  ids?: string
  @ApiPropertyOptional() @defined() @IsIn(['deleted','active','disabled','DRAFT','PUBLISHED','TV_SERIES','MOVIE'])
  filter?: 'deleted' | 'active' | 'disabled' | 'DRAFT' | 'PUBLISHED' | 'TV_SERIES' | 'MOVIE'
}

export class Browse extends Search {
  @genresFilter() genre?: string
  @genresFilter() country?: string
  @ApiPropertyOptional() @defined() @Type(() => Number) @number(1888, yearMax) year?: number
  @ApiPropertyOptional({ enum: Kind }) @defined() @IsEnum(Kind) kind?: Kind
  @ApiPropertyOptional({ enum: ReleaseStatus }) @defined() @IsEnum(ReleaseStatus) releaseStatus?: ReleaseStatus
  @ApiPropertyOptional({ enum: qualities }) @defined() @IsIn(qualities) quality?: string
  @ApiPropertyOptional({ enum: ['latest', 'popular', 'rating'] }) @defined()
  @IsIn(['latest', 'popular', 'rating']) sort?: string
}

export class LabelInput {
  @text() name!: string
  @ApiProperty() @Matches(slug) @MaxLength(150) slug!: string
}
export class EditLabel extends PartialType(LabelInput, patch) {}

export class PersonInput {
  @text() name!: string
  @ApiPropertyOptional({ type: String, nullable: true }) @IsOptional() @IsString() @MaxLength(8000) bio?: string | null
  @day() birthDate?: string | null
  @asset() nationalityId?: string | null
  @asset() imageId?: string | null
}
export class EditPerson extends PartialType(PersonInput, patch) {}

export class CreditInput {
  @ref() personId!: string
  @ApiProperty({ enum: CreditRole }) @IsEnum(CreditRole) role!: CreditRole
  @ApiPropertyOptional() @defined() @IsString() @MaxLength(100) characterName?: string
  @ApiPropertyOptional() @defined() @number(0) position?: number
}
export class CreditsInput {
  @ApiProperty({ type: [CreditInput] }) @IsArray() @ArrayMaxSize(150)
  @IsObject({ each: true }) @ValidateNested({ each: true }) @Type(() => CreditInput)
  credits!: CreditInput[]
}

export class MovieInput {
  @ApiProperty() @Matches(slug) @MaxLength(150) slug!: string
  @text() title!: string
  @ApiPropertyOptional({ type: String, nullable: true }) @IsOptional() @IsString() @MaxLength(191) originalTitle?: string | null
  @text(10000) synopsis!: string
  @ApiProperty({ enum: Kind }) @IsEnum(Kind) kind!: Kind
  @number(1888, yearMax) releaseYear!: number
  @day() releaseDate?: string | null
  @ApiPropertyOptional({ type: Number, nullable: true }) @IsOptional() @number(1, 86400) durationSeconds?: number | null
  @text(32) language!: string
  @ApiProperty({ enum: ['NR', 'P', 'K', 'T13', 'T16', 'T18'], description: 'NR: chưa phân loại' })
  @IsIn(['NR', 'P', 'K', 'T13', 'T16', 'T18']) ageRating!: string
  @ApiPropertyOptional({ enum: qualities, nullable: true }) @IsOptional() @IsIn(qualities) quality?: string | null
  @ApiPropertyOptional({ enum: ReleaseStatus }) @defined() @IsEnum(ReleaseStatus) releaseStatus?: ReleaseStatus
  @ApiPropertyOptional() @defined() @IsBoolean() featured?: boolean
  @asset() posterId?: string | null
  @asset() backdropId?: string | null
  @asset() trailerId?: string | null
  @ids() genreIds?: string[]
  @ids() countryIds?: string[]
  @ApiPropertyOptional({ type: [CreditInput] }) @defined() @IsArray() @ArrayMaxSize(150)
  @IsObject({ each: true }) @ValidateNested({ each: true }) @Type(() => CreditInput)
  credits?: CreditInput[]
}
export class EditMovie extends PartialType(OmitType(MovieInput, ['slug', 'kind']), patch) {}

export class SeasonInput {
  @ref() movieId!: string
  @number() number!: number
  @text() title!: string
}
export class EditSeason extends PartialType(OmitType(SeasonInput, ['movieId']), patch) {}

export class EpisodeInput {
  @ref() seasonId!: string
  @number() number!: number
  @text() title!: string
  @ApiPropertyOptional({ type: String, nullable: true }) @IsOptional() @IsString() @MaxLength(10000) synopsis?: string | null
  @ApiPropertyOptional({ type: Number, nullable: true }) @IsOptional() @number(1, 86400) durationSeconds?: number | null
  @day() airDate?: string | null
  @asset() thumbnailId?: string | null
}
export class EditEpisode extends PartialType(OmitType(EpisodeInput, ['seasonId']), patch) {}

export class EpisodeOrder {
  @ApiProperty({ type: [String], description: 'ID tập cùng mùa, theo thứ tự mới trên các vị trí đã chọn' })
  @IsArray() @ArrayMinSize(2) @ArrayMaxSize(100) @ArrayUnique() @Matches(id, { each: true })
  episodeIds!: string[]
}

export class BannerInput {
  @ref() movieId!: string
  @asset() assetId?: string | null
  @text() title!: string
  @ApiPropertyOptional({ type: String, nullable: true }) @IsOptional() @IsString() @MaxLength(2000) description?: string | null
  @number(0) position!: number
  @ApiProperty() @IsBoolean() enabled!: boolean
  @instant() activeFrom!: string
  @ApiPropertyOptional({ type: String, nullable: true }) @IsOptional() @instant() activeTo?: string | null
}
export class EditBanner extends PartialType(BannerInput, patch) {}
