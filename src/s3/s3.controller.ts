import {
	BadRequestException,
	Body,
	Controller,
	HttpCode,
	Post
} from '@nestjs/common'

import { Auth } from 'src/auth/decorators/auth.decorator'

import { PresignUploadDto } from './dto/presign-upload.dto'
import { S3Service } from './s3.service'

@Auth()
@Controller('s3')
export class S3Controller {
	constructor(private readonly s3Service: S3Service) {}

	@HttpCode(200)
	@Post('presign-upload')
	async presignUpload(@Body() dto: PresignUploadDto) {
		const allowedPrefixes = ['products', 'profiles', 'comments', 'banners']
		const folder = (dto.folder || '').trim()
		if (!folder) {
			throw new BadRequestException('folder is required')
		}
		const normalizedFolder = folder.replace(/\\/g, '/').replace(/^\/+/, '')
		if (!allowedPrefixes.some(p => normalizedFolder.startsWith(p))) {
			throw new BadRequestException('Invalid folder')
		}

		const results = await Promise.all(
			dto.files.map(async file => {
				const key = this.s3Service.generateObjectKey({
					folder: normalizedFolder,
					filename: file.filename
				})
				const url = await this.s3Service.getPresignedUploadUrl({
					key,
					contentType: file.contentType
				})
				return {
					key,
					url,
					publicUrl: this.s3Service.getPublicUrl(key)
				}
			})
		)

		return { uploads: results }
	}
}
