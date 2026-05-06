import { extname } from 'path'
import { S3Client } from '@aws-sdk/client-s3'
import { BadRequestException } from '@nestjs/common'
import { ConfigService } from '@nestjs/config'
import { FileInterceptor, FilesInterceptor } from '@nestjs/platform-express'
import type { Request } from 'express'
import * as multerS3 from 'multer-s3'

const ALLOWED_IMAGE_TYPES = [
	'image/jpeg',
	'image/jpg',
	'image/png',
	'image/webp'
]
const MAX_FILE_SIZE = 5 * 1024 * 1024 // 5MB

type FileCallback = (error: Error | null, acceptFile: boolean) => void
type FileNameCallback = (error: Error | null, filename: string) => void

const fileFilter = (
	req: Request,
	file: Express.Multer.File,
	cb: FileCallback
): void => {
	if (!ALLOWED_IMAGE_TYPES.includes(file.mimetype)) {
		return cb(
			new BadRequestException('Only images are allowed (jpg, jpeg, png, webp)'),
			false
		)
	}
	cb(null, true)
}

let s3Storage: any = null

export const createS3Storage = (configService: ConfigService) => {
	if (s3Storage) return s3Storage

	const region = configService.get<string>('AWS_REGION') || 'eu-north-1'
	const accessKeyId = configService.get<string>('AWS_ACCESS_KEY_ID')
	const secretAccessKey = configService.get<string>('AWS_SECRET_ACCESS_KEY')
	const bucket = configService.get<string>('AWS_S3_BUCKET') || 'velvoo-uploads'

	if (!accessKeyId || !secretAccessKey) {
		throw new Error('AWS credentials are not properly configured')
	}

	s3Storage = multerS3({
		s3: new S3Client({
			region,
			credentials: {
				accessKeyId,
				secretAccessKey
			}
		}),
		bucket,
		metadata: (req, file, cb) => {
			cb(null, { fieldName: file.fieldname })
		},
		key: (req, file, cb) => {
			const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1e9)
			cb(null, `${uniqueSuffix}${extname(file.originalname)}`)
		},
		contentType: multerS3.AUTO_CONTENT_TYPE,
		acl: 'public-read'
	})

	return s3Storage
}

export function ImagesUploadInterceptor(fieldName = 'files', maxCount = 10) {
	return FilesInterceptor(fieldName, maxCount, {
		storage: null, // Will be set dynamically
		fileFilter,
		limits: {
			fileSize: MAX_FILE_SIZE,
			files: maxCount
		}
	})
}

export function SingleImageUploadInterceptor(fieldName = 'file') {
	return FileInterceptor(fieldName, {
		storage: null, // Will be set dynamically
		fileFilter,
		limits: {
			fileSize: MAX_FILE_SIZE,
			files: 1
		}
	})
}
