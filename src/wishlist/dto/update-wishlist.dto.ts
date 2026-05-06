import { IsNotEmpty, IsOptional, IsString, MaxLength } from 'class-validator'

export class UpdateWishlistDto {
	@IsOptional()
	@IsString({ message: 'Wishlist name must be a string' })
	@IsNotEmpty({ message: 'Wishlist name is required' })
	@MaxLength(64, { message: 'Wishlist name must not exceed 64 characters' })
	name?: string
}
