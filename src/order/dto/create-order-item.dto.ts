import { IsInt, IsString, Min } from 'class-validator'

export class CreateOrderItemDto {
	@IsString({ message: 'Product ID must be a string' })
	product_id: string

	@IsInt({ message: 'Quantity must be an integer' })
	@Min(1, { message: 'Quantity must be greater than 0' })
	quantity: number
}
