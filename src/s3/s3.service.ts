import { randomUUID } from 'crypto'
import {
	CopyObjectCommand,
	DeleteObjectCommand,
	GetObjectCommand,
	PutObjectCommand,
	S3Client
} from '@aws-sdk/client-s3'
import { getSignedUrl } from '@aws-sdk/s3-request-presigner'
import { Injectable, Logger } from '@nestjs/common'
import { ConfigService } from '@nestjs/config'

import { S3DeleteResult, S3UploadResult } from './interfaces/s3.interface'

@Injectable()
export class S3Service {
	private readonly logger = new Logger(S3Service.name)
	private readonly s3Client: S3Client
	private readonly bucketName: string

	constructor(private readonly configService: ConfigService) {
		this.bucketName =
			this.configService.get<string>('AWS_S3_BUCKET') ||
			process.env.AWS_S3_BUCKET ||
			'velvoo-uploads'

		const region =
			this.configService.get<string>('AWS_REGION') ||
			process.env.AWS_REGION ||
			'eu-north-1'
		const accessKeyId =
			this.configService.get<string>('AWS_ACCESS_KEY_ID') ||
			process.env.AWS_ACCESS_KEY_ID
		const secretAccessKey =
			this.configService.get<string>('AWS_SECRET_ACCESS_KEY') ||
			process.env.AWS_SECRET_ACCESS_KEY

		if (!accessKeyId || !secretAccessKey) {
			this.logger.error('AWS credentials are not properly configured')
			throw new Error('AWS credentials are not properly configured')
		}

		this.s3Client = new S3Client({
			region,
			credentials: {
				accessKeyId: accessKeyId as string,
				secretAccessKey: secretAccessKey as string
			}
		})
	}

	async getPresignedUploadUrl(params: {
		key: string
		contentType: string
		expiresIn?: number
	}): Promise<string> {
		const command = new PutObjectCommand({
			Bucket: this.bucketName,
			Key: params.key,
			ContentType: params.contentType,
			ACL: 'public-read'
		})
		return getSignedUrl(this.s3Client, command, {
			expiresIn: params.expiresIn ?? 60 * 5
		})
	}

	generateObjectKey(params: { folder: string; filename: string }): string {
		const safeFolder = params.folder
			.replace(/\\/g, '/')
			.replace(/\.+/g, '.')
			.replace(/^\/+/, '')
			.replace(/\/+$/, '')
		const sanitizedName = params.filename
			.replace(/[^a-zA-Z0-9._-]/g, '_')
			.substring(0, 80)
		return `${safeFolder}/${randomUUID()}-${sanitizedName}`
	}

	async uploadFile(
		file: Express.Multer.File,
		key?: string
	): Promise<S3UploadResult> {
		try {
			const fileKey = key || this.generateFileKey(file.originalname)

			const command = new PutObjectCommand({
				Bucket: this.bucketName,
				Key: fileKey,
				Body: file.buffer,
				ContentType: file.mimetype,
				ACL: 'public-read' // Make files publicly accessible
			})

			const result = await this.s3Client.send(command)

			const publicUrl = `https://${this.bucketName}.s3.${this.configService.get<string>('AWS_REGION') || 'eu-north-1'}.amazonaws.com/${fileKey}`

			this.logger.log(`Successfully uploaded file: ${fileKey}`)

			return {
				url: publicUrl,
				key: fileKey,
				etag: result.ETag || ''
			}
		} catch (error) {
			this.logger.error(`Failed to upload file: ${error.message}`)
			throw error
		}
	}

	async uploadMultipleFiles(
		files: Express.Multer.File[]
	): Promise<S3UploadResult[]> {
		const uploadPromises = files.map(file => this.uploadFile(file))
		return Promise.all(uploadPromises)
	}

	async deleteFile(key: string): Promise<S3DeleteResult> {
		try {
			const command = new DeleteObjectCommand({
				Bucket: this.bucketName,
				Key: key
			})

			await this.s3Client.send(command)

			this.logger.log(`Successfully deleted file: ${key}`)

			return {
				success: true,
				key
			}
		} catch (error) {
			this.logger.error(`Failed to delete file: ${error.message}`)
			return {
				success: false,
				key
			}
		}
	}

	async deleteMultipleFiles(keys: string[]): Promise<S3DeleteResult[]> {
		const deletePromises = keys.map(key => this.deleteFile(key))
		return Promise.all(deletePromises)
	}

	async getPresignedUrl(
		key: string,
		expiresIn: number = 3600
	): Promise<string> {
		try {
			const command = new GetObjectCommand({
				Bucket: this.bucketName,
				Key: key
			})

			const url = await getSignedUrl(this.s3Client, command, { expiresIn })
			return url
		} catch (error) {
			this.logger.error(`Failed to generate presigned URL: ${error.message}`)
			throw error
		}
	}

	private generateFileKey(originalName: string): string {
		const timestamp = Date.now()
		const randomString = Math.random().toString(36).substring(2, 8)
		const extension = originalName.split('.').pop()
		const sanitizedOriginalName = originalName
			.replace(/[^a-zA-Z0-9.-]/g, '_')
			.substring(0, 50)

		return `${timestamp}-${randomString}-${sanitizedOriginalName}`
	}

	getBucketName(): string {
		return this.bucketName
	}

	getPublicUrl(key: string): string {
		return `https://${this.bucketName}.s3.${this.configService.get<string>('AWS_REGION') || 'eu-north-1'}.amazonaws.com/${key}`
	}

	async moveFileToProductFolder(
		oldKey: string,
		productId: string
	): Promise<string> {
		try {
			// Extract filename from old key
			const filename = oldKey.split('/').pop()

			// Create new key with product folder
			const newKey = `products/${productId}/${filename}`

			// Copy file to new location
			const copyCommand = new CopyObjectCommand({
				Bucket: this.bucketName,
				CopySource: `${this.bucketName}/${oldKey}`,
				Key: newKey,
				ACL: 'public-read'
			})

			await this.s3Client.send(copyCommand)

			// Delete old file
			await this.deleteFile(oldKey)

			this.logger.log(`Successfully moved file from ${oldKey} to ${newKey}`)

			return this.getPublicUrl(newKey)
		} catch (error) {
			this.logger.error(`Failed to move file: ${error.message}`)
			throw error
		}
	}

	async organizeProductImages(
		imageUrls: string[],
		productId: string
	): Promise<string[]> {
		const organizedUrls: string[] = []

		for (const url of imageUrls) {
			if (url.startsWith('https://')) {
				// Extract key from S3 URL
				const urlParts = url.split('/')
				const key = urlParts.slice(3).join('/') // Remove https://bucket.s3.region.amazonaws.com/

				// Check if file is already in product folder
				if (key.startsWith(`products/${productId}/`)) {
					// File is already in correct folder
					organizedUrls.push(url)
				} else {
					// Move file to product folder
					const newUrl = await this.moveFileToProductFolder(key, productId)
					organizedUrls.push(newUrl)
				}
			} else {
				// Local file, keep as is (backward compatibility)
				organizedUrls.push(url)
			}
		}

		return organizedUrls
	}

	extractKeyFromUrl(url: string): string | null {
		if (!url.startsWith('https://')) {
			return null // Not an S3 URL
		}

		const urlParts = url.split('/')
		return urlParts.slice(3).join('/') // Remove https://bucket.s3.region.amazonaws.com/
	}
}
