import {
	IsEmail,
	IsEnum,
	IsNotEmpty,
	IsOptional,
	IsString,
	Matches,
	MinLength
} from 'class-validator'

import { Role } from 'prisma/generated/prisma'

export class CreateUserDto {
	@IsString({ message: 'First name must be a string' })
	@IsNotEmpty({ message: 'First name is required' })
	first_name: string

	@IsString({ message: 'Last name must be a string' })
	@IsNotEmpty({ message: 'Last name is required' })
	last_name: string

	@IsString({ message: 'Email must be a string' })
	@IsNotEmpty({ message: 'Email is required' })
	@IsEmail({}, { message: 'Email must be a valid email address' })
	email: string

	@IsEnum(Role, { message: 'Role must be one of: ADMIN, SELLER, USER' })
	@IsNotEmpty({ message: 'Role is required' })
	role: Role

	@MinLength(6, { message: 'Password must be at least 6 characters long' })
	@Matches(/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)/, {
		message:
			'Password must contain at least one uppercase letter, one lowercase letter, and one number'
	})
	@IsNotEmpty({ message: 'Password is required' })
	password: string

	@IsOptional()
	@IsString({ message: 'Avatar URL must be a string' })
	avatar_url?: string
}
