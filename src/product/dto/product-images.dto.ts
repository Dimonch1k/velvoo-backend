import { IsArray, IsNotEmpty, IsString } from 'class-validator'

export class ProductImagesDto {
	@IsArray()
	@IsString({ each: true })
	@IsNotEmpty({ each: true })
	image_urls: string[]
}
