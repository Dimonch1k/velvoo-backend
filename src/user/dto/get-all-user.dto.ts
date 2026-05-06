import { IsEnum, IsOptional, IsString } from 'class-validator'

import { Role } from 'prisma/generated/prisma'

import { PaginationDto } from 'src/pagination/pagination.dto'

export class GetAllUserDto extends PaginationDto {
	@IsOptional()
	@IsString()
	search?: string

	@IsOptional()
	@IsEnum(Role)
	role?: Role
}
