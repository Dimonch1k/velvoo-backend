import { ArrayMaxSize, IsArray, IsNotEmpty, IsString } from 'class-validator'

export class AddCommentImagesDto {
	@IsArray()
	@ArrayMaxSize(3)
	@IsString({ each: true })
	urls: string[]
}

export class ReplaceCommentImageDto {
	@IsString()
	@IsNotEmpty()
	url: string
}
