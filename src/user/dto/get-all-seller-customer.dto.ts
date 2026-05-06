import { IsOptional, IsString } from 'class-validator'

import { PaginationDto } from 'src/pagination/pagination.dto'

export class GetAllSellerCustomerDto extends PaginationDto {
	@IsOptional()
	@IsString()
	search?: string
}
