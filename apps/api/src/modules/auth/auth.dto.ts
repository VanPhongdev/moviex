import { ApiProperty, IntersectionType } from '@nestjs/swagger'
import { Transform } from 'class-transformer'
import { IsEmail, IsString, Length, Matches, MaxLength, ValidateBy } from 'class-validator'

export function validPassword(value: unknown) {
  return typeof value === 'string' && [...value].length >= 12 &&
    Buffer.byteLength(value, 'utf8') <= 72 && !value.includes('\0') && value.trim().length > 0
}

export const Password = () => ValidateBy({
  name: 'bcryptPassword', validator: { validate: validPassword },
})

export const Trim = () => Transform(({ value }) => typeof value === 'string' ? value.trim() : value)

export class EmailDto {
  @ApiProperty({ format: 'email', maxLength: 254 })
  @Transform(({ value }) => typeof value === 'string' ? value.trim().toLowerCase() : value)
  @IsEmail()
  @MaxLength(254)
  email!: string
}

export class LoginDto extends EmailDto {
  @ApiProperty({ format: 'password', minLength: 12, description: 'Tối đa 72 byte UTF-8' })
  @Password()
  password!: string
}

export class NameDto {
  @ApiProperty({ minLength: 1, maxLength: 80 })
  @Trim()
  @IsString()
  @Length(1, 80)
  displayName!: string
}

export class RegisterDto extends IntersectionType(LoginDto, NameDto) {}

export class TokenDto {
  @ApiProperty({ writeOnly: true })
  @Matches(/^[A-Za-z0-9_-]{43}$/)
  token!: string
}

export class ResetDto extends TokenDto {
  @ApiProperty({ format: 'password', minLength: 12, description: 'Tối đa 72 byte UTF-8' })
  @Password()
  newPassword!: string
}

export class ChangeDto {
  @ApiProperty({ format: 'password' })
  @Password()
  currentPassword!: string

  @ApiProperty({ format: 'password', minLength: 12, description: 'Tối đa 72 byte UTF-8' })
  @Password()
  newPassword!: string
}

export class AccessDto {
  @ApiProperty() accessToken!: string
  @ApiProperty({ example: 600 }) expiresIn!: number
}

export class AcceptedDto {
  @ApiProperty() message!: string
}

export class HttpErrorDto {
  @ApiProperty() code!: string
  @ApiProperty() message!: string
  @ApiProperty() requestId!: string
}
