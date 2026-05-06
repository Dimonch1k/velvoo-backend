import { IsOptional, IsString } from 'class-validator'

export class SetProfileImageDto {
	@IsOptional()
	@IsString()
	key?: string

	@IsOptional()
	@IsString()
	url?: string
}
