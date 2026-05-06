import { IsArray, IsNotEmpty, IsString } from 'class-validator'

export class ReorderBannersDto {
	@IsArray({ message: 'banner_ids must be an array' })
	@IsString({ each: true, message: 'Each banner id must be a string' })
	@IsNotEmpty({ each: true, message: 'Banner id cannot be empty' })
	banner_ids: string[]
}
