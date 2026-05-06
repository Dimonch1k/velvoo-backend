import { IsEnum, IsOptional, IsString } from 'class-validator'

import { ConversationType } from 'prisma/generated/prisma'

export class CreateConversationDto {
	@IsOptional()
	@IsString({ message: 'Customer ID must be a string' })
	customer_id?: string

	@IsOptional()
	@IsString({ message: 'Seller ID must be a string' })
	seller_id?: string

	@IsOptional()
	@IsString({ message: 'Admin ID must be a string' })
	admin_id?: string

	@IsOptional()
	@IsString({ message: 'Order ID must be a string' })
	order_id?: string

	@IsOptional()
	@IsEnum(ConversationType, {
		message: 'Type must be a valid conversation type'
	})
	type?: ConversationType
}
