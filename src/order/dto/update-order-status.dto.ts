import { IsEnum } from 'class-validator'

import { OrderStatus } from 'prisma/generated/prisma'

export class UpdateOrderStatusDto {
	@IsEnum(OrderStatus, {
		message: `Invalid status. Available: ${Object.values(OrderStatus).join(', ')}`
	})
	status: OrderStatus
}
