import { IsNotEmpty, IsString, Matches, MinLength } from 'class-validator'

export class ChangePasswordDto {
	@IsString({ message: 'Current password must be a string' })
	@IsNotEmpty({ message: 'Current password is required' })
	current_password: string

	@MinLength(6, { message: 'Password must be at least 6 characters long' })
	@Matches(/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)/, {
		message:
			'Password must contain at least one uppercase letter, one lowercase letter, and one number'
	})
	@IsNotEmpty({ message: 'Password is required' })
	new_password: string
	@IsNotEmpty({ message: 'Confirmation of password is required' })
	confirm_new_password: string
}
