import { IsArray, IsNotEmpty, IsString } from 'class-validator'

export class CreateCheckoutSessionDto {
	@IsArray({ message: 'Order IDs must be an array' })
	@IsNotEmpty({ message: 'Order IDs list cannot be empty' })
	@IsString({ each: true, message: 'Order ID must be a string' })
	order_ids: string[]
}
