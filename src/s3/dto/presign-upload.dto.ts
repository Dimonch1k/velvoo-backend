import { Type } from 'class-transformer'
import { IsArray, IsOptional, IsString, ValidateNested } from 'class-validator'

export class PresignUploadFileDto {
	@IsString()
	filename: string

	@IsString()
	contentType: string
}

export class PresignUploadDto {
	@IsOptional()
	@IsString()
	folder?: string

	@IsArray()
	@ValidateNested({ each: true })
	@Type(() => PresignUploadFileDto)
	files: PresignUploadFileDto[]
}
