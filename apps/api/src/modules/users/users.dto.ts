import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger'
import { IsBoolean, IsIn, ValidateIf } from 'class-validator'

export const avatars = ['sun', 'moon', 'star'] as const
export type Avatar = typeof avatars[number]

export class AvatarDto {
  @ApiProperty({ enum: avatars })
  @IsIn(avatars)
  avatar!: Avatar
}

export class PreferencesDto {
  @ApiPropertyOptional()
  @ValidateIf((_obj, value) => value !== undefined)
  @IsBoolean()
  releases?: boolean

  @ApiPropertyOptional()
  @ValidateIf((_obj, value) => value !== undefined)
  @IsBoolean()
  replies?: boolean

  @ApiPropertyOptional()
  @ValidateIf((_obj, value) => value !== undefined)
  @IsBoolean()
  broadcasts?: boolean
}

export class ProfileDto {
  @ApiProperty() id!: string
  @ApiProperty() email!: string
  @ApiProperty() displayName!: string
  @ApiProperty({ enum: ['USER', 'ADMIN'] }) role!: string
  @ApiProperty({ type: String, format: 'date-time' }) verifiedAt!: Date
  @ApiProperty({ type: String, nullable: true, description: 'Data URI mẫu hoặc URL ảnh riêng cần Bearer' }) avatar!: string | null
  @ApiProperty({ type: PreferencesDto }) preferences!: PreferencesDto
}

export class SessionDto {
  @ApiProperty() id!: string
  @ApiProperty() current!: boolean
  @ApiProperty() createdAt!: Date
  @ApiProperty() expiresAt!: Date
  @ApiProperty({ type: Date, nullable: true }) lastUsedAt!: Date | null
}
