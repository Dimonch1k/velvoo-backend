import { Type } from 'class-transformer'
import {
	IsArray,
	IsIn,
	IsNotEmpty,
	IsNumber,
	IsString,
	Min,
	ValidateNested
} from 'class-validator'

import { DeliveryProvider, PaymentMethod } from 'prisma/generated/prisma'

import { CreateOrderItemDto } from './create-order-item.dto'

export class CreateOrderDto {
	@IsArray({ message: 'Items must be an array' })
	@ValidateNested({ each: true })
	@Type(() => CreateOrderItemDto)
	@IsNotEmpty({ message: 'Items list cannot be empty' })
	items: CreateOrderItemDto[]

	@IsIn([DeliveryProvider.NOVA_POSHTA, DeliveryProvider.UKRPOSHTA], {
		message: 'Invalid delivery provider'
	})
	delivery_provider: DeliveryProvider

	@IsString({ message: 'Delivery city must be a string' })
	@IsNotEmpty({ message: 'Delivery city is required' })
	delivery_city: string

	@IsString({ message: 'Delivery postal code must be a string' })
	@IsNotEmpty({ message: 'Delivery postal code is required' })
	delivery_postal_code: string

	@IsString({ message: 'Delivery post office number must be a string' })
	@IsNotEmpty({ message: 'Delivery post office number is required' })
	delivery_post_office_number: string

	@IsString({ message: 'Recipient first name must be a string' })
	@IsNotEmpty({ message: 'Recipient first name is required' })
	recipient_first_name: string

	@IsString({ message: 'Recipient last name must be a string' })
	@IsNotEmpty({ message: 'Recipient last name is required' })
	recipient_last_name: string

	@IsString({ message: 'Recipient phone must be a string' })
	@IsNotEmpty({ message: 'Recipient phone is required' })
	recipient_phone: string

	@IsIn([PaymentMethod.STRIPE, PaymentMethod.CASH_ON_DELIVERY], {
		message: 'Invalid payment method'
	})
	payment_method: PaymentMethod

	@IsNumber({}, { message: 'Total amount must be a number' })
	@Min(1, { message: 'Total amount must be greater than 0' })
	total_amount: number
}
