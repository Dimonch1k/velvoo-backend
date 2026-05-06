import { IsNotEmpty, IsString } from 'class-validator'

export class AddWishlistItemDto {
	@IsString({ message: 'Product ID must be a string' })
	@IsNotEmpty({ message: 'Product ID is required' })
	product_id: string
}
