import { IsNotEmpty, IsString, Matches, MinLength } from 'class-validator'

export class ResetPasswordDto {
	@IsString({ message: 'UID must be a string' })
	@IsNotEmpty({ message: 'UID is required' })
	uid: string

	@IsString({ message: 'Token must be a string' })
	@IsNotEmpty({ message: 'Token is required' })
	token: string

	@MinLength(6, { message: 'Password must be at least 6 characters long' })
	@Matches(/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)/, {
		message:
			'Password must contain at least one uppercase letter, one lowercase letter, and one number'
	})
	@IsNotEmpty({ message: 'Password is required' })
	password: string

	@IsNotEmpty({ message: 'Password confirmation is required' })
	confirm_password: string
}
