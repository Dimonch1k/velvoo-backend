import { IsArray, IsNotEmpty, IsString } from 'class-validator'

import { CreateProductDto } from './create-product.dto'

export class CreateProductWithImagesDto extends CreateProductDto {
	@IsArray()
	@IsString({ each: true })
	@IsNotEmpty({ each: true })
	image_urls: string[]
}
