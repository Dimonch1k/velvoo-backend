import { IsInt, Min } from 'class-validator'

export class UpdateCartItemDto {
	@IsInt({ message: 'Quantity must be an integer' })
	@Min(1, { message: 'Quantity must be greater than 0' })
	quantity: number
}
