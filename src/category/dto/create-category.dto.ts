import { IsNotEmpty, IsOptional, IsString } from 'class-validator'

export class CreateCategoryDto {
	@IsString({ message: 'Name must be a string' })
	@IsNotEmpty({ message: 'Name is required' })
	name: string

	@IsOptional()
	@IsString()
	slug?: string

	@IsOptional()
	@IsString()
	parent_id?: string
}
