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
const MAX_FILE_SIZE = 5 * 1024 * 1024 // 5MB

// Create a proper interceptor decorator function
export const S3ImagesUploadInterceptor = () => {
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
				// Extract product ID from request parameters or create a temporary folder
				let productId = 'temp'

				// Try to get product ID from different possible sources
				if (req.params && req.params.id) {
					productId = req.params.id // For /products/:id/images
				} else if (req.body && req.body.productId) {
					productId = req.body.productId // For product creation
				} else if (req.query && req.query.productId) {
					productId = req.query.productId // For query param
				}

				const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1e9)
				const sanitizedOriginalName = file.originalname
					.replace(/[^a-zA-Z0-9.-]/g, '_')
					.substring(0, 50)

				// Create folder structure: products/{productId}/{filename}
				const key = `products/${productId}/${uniqueSuffix}-${sanitizedOriginalName}`
				cb(null, key)
			},
			contentType: multerS3.AUTO_CONTENT_TYPE,
			acl: 'public-read'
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
	return FilesInterceptor('images', 10, {
		storage: createS3Storage(),
		fileFilter,
		limits: {
			fileSize: MAX_FILE_SIZE,
			files: 10
		}
	})
}
