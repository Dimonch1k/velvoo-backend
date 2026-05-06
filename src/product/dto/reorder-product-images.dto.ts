import { IsArray, IsNotEmpty, IsString } from 'class-validator'

export class ReorderProductImagesDto {
	@IsArray({ message: 'image_ids must be an array' })
	@IsString({ each: true, message: 'Each image id must be a string' })
	@IsNotEmpty({ each: true, message: 'Image id cannot be empty' })
	image_ids: string[]
}
