import { IsEmail, IsOptional, IsString } from 'class-validator'

export class UpdateUserInfoDto {
	@IsOptional()
	@IsString({ message: 'First name must be a string' })
	first_name?: string

	@IsOptional()
	@IsString({ message: 'Last name must be a string' })
	last_name?: string

	@IsOptional()
	@IsEmail({}, { message: 'Invalid email format' })
	email?: string

	@IsOptional()
	@IsString({ message: 'Current password must be a string' })
	current_password?: string

	@IsOptional()
	@IsString({ message: 'Avatar URL must be a string' })
	avatar_url?: string
}
