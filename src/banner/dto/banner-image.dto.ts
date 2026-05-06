import { IsNotEmpty, IsString } from 'class-validator'

export class BannerImageDto {
	@IsString()
	@IsNotEmpty()
	image_key: string

	@IsString()
	@IsNotEmpty()
	image_url: string
}
