import { S3Client } from '@aws-sdk/client-s3'
import { BadRequestException } from '@nestjs/common'
import { FilesInterceptor } from '@nestjs/platform-express'
import * as multerS3 from 'multer-s3'

const ALLOWED_IMAGE_TYPES = [
	'image/jpeg',
	'image/jpg',
	'image/png',
	'image/webp'
]
const MAX_FILE_SIZE = 5 * 1024 * 1024 // 5MB for comment images

// Create a proper interceptor decorator function for comment images
export const S3CommentUploadInterceptor = (maxFiles: number = 3) => {
	// Create S3 storage function
	const createS3Storage = () => {
		const region = process.env.AWS_REGION || 'eu-north-1'
		const accessKeyId = process.env.AWS_ACCESS_KEY_ID
		const secretAccessKey = process.env.AWS_SECRET_ACCESS_KEY
		const bucket = process.env.AWS_S3_BUCKET || 'velvoo-uploads'

		if (!accessKeyId || !secretAccessKey) {
			throw new BadRequestException(
				'AWS credentials are not properly configured'
			)
		}

		return multerS3({
			s3: new S3Client({
				region,
				credentials: {
					accessKeyId,
					secretAccessKey
				}
			}),
			bucket,
			metadata: (req: any, file: Express.Multer.File, cb: any) => {
				cb(null, { fieldName: file.fieldname })
			},
			key: (req: any, file: Express.Multer.File, cb: any) => {
				// Extract comment ID from request parameters
				const commentId = req.params.id || 'temp'

				const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1e9)
				const sanitizedOriginalName = file.originalname
					.replace(/[^a-zA-Z0-9.-]/g, '_')
					.substring(0, 50)

				// Create folder structure: comments/{commentId}/{filename}
				const key = `comments/${commentId}/${uniqueSuffix}-${sanitizedOriginalName}`
				cb(null, key)
			},
			contentType: multerS3.AUTO_CONTENT_TYPE
			// acl: 'public-read', // Remove if you still have permission issues
		})
	}

	const fileFilter = (req: any, file: Express.Multer.File, cb: any) => {
		if (!ALLOWED_IMAGE_TYPES.includes(file.mimetype)) {
			return cb(
				new BadRequestException(
					'Only images are allowed (jpg, jpeg, png, webp)'
				),
				false
			)
		}
		cb(null, true)
	}

	// Return the FilesInterceptor decorator
	return FilesInterceptor('images', maxFiles, {
		storage: createS3Storage(),
		fileFilter,
		limits: {
			fileSize: MAX_FILE_SIZE,
			files: maxFiles
		}
	})
}
