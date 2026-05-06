import {
	IsBoolean,
	IsEmail,
	IsNotEmpty,
	IsOptional,
	IsString,
	Matches,
	MinLength
} from 'class-validator'

export class SellerRegisterDto {
	@IsString({ message: 'Store name must be a string' })
	@IsNotEmpty({ message: 'Store name is required' })
	store_name: string

	@IsString({ message: 'Company name must be a string' })
	@IsNotEmpty({ message: 'Company name is required' })
	company_name: string

	@IsOptional()
	@IsString({ message: 'Website URL must be a string' })
	website_url?: string

	@IsOptional()
	@IsBoolean({ message: 'No website must be a boolean' })
	no_website?: boolean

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

	@MinLength(6, { message: 'Password must be at least 6 characters long' })
	@Matches(/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)/, {
		message:
			'Password must contain at least one uppercase letter, one lowercase letter, and one number'
	})
	@IsNotEmpty({ message: 'Password is required' })
	password: string

	@IsString({ message: 'Phone number must be a string' })
	@IsNotEmpty({ message: 'Phone number is required' })
	phone_number: string
}
