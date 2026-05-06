import { IsOptional, IsString } from 'class-validator'

import { PaginationDto } from 'src/pagination/pagination.dto'

export class GetAllOrderDto extends PaginationDto {
	@IsOptional()
	@IsString()
	search?: string
}
