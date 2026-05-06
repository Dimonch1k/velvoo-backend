import { Type } from 'class-transformer'
import { IsNumber, IsOptional, IsString, Max, Min } from 'class-validator'

import { PaginationDto } from 'src/pagination/pagination.dto'

export class GetAllCategoryDto extends PaginationDto {
	@IsOptional()
	@IsString()
	search?: string

	@IsOptional()
	@Type(() => Number)
	@IsNumber({}, { message: 'Limit must be a number' })
	@Min(1, { message: 'Limit must be at least 1' })
	@Max(1000, { message: 'Limit cannot exceed 100' })
	limit?: number = 20
}
