import { BadRequestException } from '@nestjs/common'
import { Transform, Type } from 'class-transformer'
import {
	IsArray,
	IsNotEmpty,
	IsNumber,
	IsOptional,
	IsString,
	Min,
	ValidateNested
} from 'class-validator'

class ProductSpecificationItemDto {
	@IsString({ message: 'Specification key must be a string' })
	@IsNotEmpty({ message: 'Specification key is required' })
	key: string

	@IsString({ message: 'Specification value must be a string' })
	@IsNotEmpty({ message: 'Specification value is required' })
	value: string
}

export class CreateProductDto {
	@IsString({ message: 'Title must be a string' })
	@IsNotEmpty({ message: 'Title is required' })
	title: string

	@IsString({ message: 'Description must be a string' })
	@IsNotEmpty({ message: 'Description is required' })
	description: string

	@Transform(({ value }) => {
		const number = parseFloat(value)
		if (isNaN(number)) {
			throw new BadRequestException('Price must be a number')
		}
		return number
	})
	@IsNumber({}, { message: 'Price must be a number' })
	@IsNotEmpty({ message: 'Price is required' })
	@Min(1, { message: 'Price must be greater than 0' })
	price: number

	@IsOptional()
	@Transform(({ value }) => {
		if (value === undefined || value === '') return undefined
		if (value === null) return null
		const number = parseFloat(value)
		if (isNaN(number)) {
			throw new BadRequestException('Discounted price must be a number')
		}
		return number
	})
	@IsNumber({}, { message: 'Discounted price must be a number' })
	@Min(0, { message: 'Discounted price must be at least 0' })
	discounted_price?: number | null

	@Transform(({ value }) => {
		const number = parseInt(value)
		if (isNaN(number)) {
			throw new BadRequestException('Quantity must be a number')
		}
		return number
	})
	@IsNumber({}, { message: 'Quantity must be a number' })
	@IsNotEmpty({ message: 'Quantity is required' })
	@Min(0, { message: 'Quantity must be at least 0' })
	quantity: number

	@IsOptional()
	@IsString({ message: 'Category ID must be a string' })
	category_id?: string

	@IsOptional()
	@Transform(({ value }) => {
		if (!value) return undefined
		if (Array.isArray(value)) return value
		if (typeof value === 'string') {
			try {
				return JSON.parse(value)
			} catch {
				throw new BadRequestException('Invalid specifications JSON')
			}
		}
		return value
	})
	@IsArray({ message: 'Specifications must be an array' })
	@Type(() => ProductSpecificationItemDto)
	@ValidateNested({ each: true })
	specifications?: ProductSpecificationItemDto[]

	// Custom validation to ensure discounted_price is higher than price
	validate() {
		if (this.discounted_price !== undefined && this.discounted_price !== null) {
			if (this.discounted_price <= this.price) {
				throw new BadRequestException(
					'Discounted price must be higher than regular price'
				)
			}
		}
	}
}
