import { IsNotEmpty, IsString } from 'class-validator'

export class MoveWishlistItemDto {
	@IsString({ message: 'Wishlist ID must be a string' })
	@IsNotEmpty({ message: 'Wishlist ID is required' })
	to_wishlist_id: string
}
