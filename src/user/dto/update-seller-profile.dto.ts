import { IsBoolean, IsNotEmpty, IsOptional, IsString } from 'class-validator'

export class UpdateSellerProfileDto {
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

	@IsString({ message: 'Phone number must be a string' })
	@IsNotEmpty({ message: 'Phone number is required' })
	phone_number: string
}
