import { extname } from 'path'
import { S3Client } from '@aws-sdk/client-s3'
import {
	BadRequestException,
	CallHandler,
	ExecutionContext,
	Injectable,
	NestInterceptor
} from '@nestjs/common'
import { ConfigService } from '@nestjs/config'
import { FilesInterceptor } from '@nestjs/platform-express'
import * as multerS3 from 'multer-s3'
import { Observable } from 'rxjs'

const ALLOWED_IMAGE_TYPES = [
	'image/jpeg',
	'image/jpg',
	'image/png',
	'image/webp'
]
const MAX_FILE_SIZE = 5 * 1024 * 1024 // 5MB

@Injectable()
export class S3ImagesUploadInterceptor implements NestInterceptor {
	private interceptor: any

	constructor(
		configService: ConfigService,
		fieldName = 'files',
		maxCount = 10
	) {
		const region = configService.get<string>('AWS_REGION') || 'eu-north-1'
		const accessKeyId = configService.get<string>('AWS_ACCESS_KEY_ID')
		const secretAccessKey = configService.get<string>('AWS_SECRET_ACCESS_KEY')
		const bucket =
			configService.get<string>('AWS_S3_BUCKET') || 'velvoo-uploads'

		if (!accessKeyId || !secretAccessKey) {
			throw new Error('AWS credentials are not properly configured')
		}

		const s3Storage = multerS3({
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

		this.interceptor = FilesInterceptor(fieldName, maxCount, {
			storage: s3Storage,
			fileFilter,
			limits: {
				fileSize: MAX_FILE_SIZE,
				files: maxCount
			}
		})
	}

	intercept(context: ExecutionContext, next: CallHandler): Observable<any> {
		return this.interceptor.intercept(context, next)
	}
}

export function createS3ImagesUploadInterceptor(
	fieldName = 'files',
	maxCount = 10
) {
	return (target: any, propertyKey: string, descriptor: PropertyDescriptor) => {
		const originalMethod = descriptor.value

		descriptor.value = function (...args: any[]) {
			const configService =
				this.configService || this.constructor.prototype.configService
			if (!configService) {
				throw new Error(
					'ConfigService is required. Make sure it is injected in your controller.'
				)
			}

			const interceptor = new S3ImagesUploadInterceptor(
				configService,
				fieldName,
				maxCount
			)
			return interceptor.intercept(args[0], {
				handle: () => originalMethod.apply(this, args)
			})
		}
	}
}
