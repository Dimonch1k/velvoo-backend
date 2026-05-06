import { Transform, Type } from 'class-transformer'
import {
	IsArray,
	IsEnum,
	IsNumber,
	IsOptional,
	IsString,
	Min
} from 'class-validator'

import { PaginationDto } from 'src/pagination/pagination.dto'

export enum EnumProductSort {
	NEWEST = 'newest',
	OLDEST = 'oldest',
	PRICE_LOW_HIGH = 'price-low-high',
	PRICE_HIGH_LOW = 'price-high-low',
	NAME_A_Z = 'name-a-z',
	NAME_Z_A = 'name-z-a',
	POPULARITY = 'popularity'
}

export class GetAllProductDto extends PaginationDto {
	@IsOptional()
	@IsEnum(EnumProductSort, {
		message: `Invalid sort type. Must be one of ${Object.values(EnumProductSort).join(', ')}`
	})
	sort?: EnumProductSort

	@IsOptional()
	@Type(() => Number)
	@IsNumber()
	@Min(0)
	min_price?: number

	@IsOptional()
	@Type(() => Number)
	@IsNumber()
	@Min(0)
	max_price?: number

	@IsOptional()
	@IsString()
	search?: string

	@IsOptional()
	@Transform(({ value }) => {
		if (value === undefined || value === null || value === '') return undefined
		if (Array.isArray(value)) return value
		return String(value)
			.split(',')
			.map(v => v.trim())
			.filter(Boolean)
	})
	@IsArray()
	@IsString({ each: true })
	category_slugs?: string[]

	@IsOptional()
	@Transform(({ value }) => {
		if (value === undefined || value === null || value === '') return undefined
		if (Array.isArray(value)) return value
		return String(value)
			.split(',')
			.map(v => v.trim())
			.filter(Boolean)
	})
	@IsArray()
	@IsString({ each: true })
	subcategory_slugs?: string[]

	@IsOptional()
	@IsString()
	seller_id?: string

	@IsOptional()
	@Transform(({ value }) => {
		if (value === undefined || value === null || value === '') return undefined
		if (Array.isArray(value)) return value
		return String(value)
			.split(',')
			.map(v => v.trim())
			.filter(Boolean)
	})
	@IsArray()
	@IsString({ each: true })
	seller_ids?: string[]
}
