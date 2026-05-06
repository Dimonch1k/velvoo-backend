import {
	BadRequestException,
	Injectable,
	Logger,
	NotFoundException
} from '@nestjs/common'

import { PrismaService } from 'src/prisma.service'
import { S3Service } from 'src/s3/s3.service'

import { BannerImageDto } from './dto/banner-image.dto'

@Injectable()
export class BannerService {
	private readonly logger = new Logger(BannerService.name)

	constructor(
		private readonly prisma: PrismaService,
		private readonly s3Service: S3Service
	) {}

	private get bannerModel() {
		return (this.prisma as any).banner
	}

	async getAllPublic() {
		return this.bannerModel.findMany({
			orderBy: { order: 'asc' }
		})
	}

	async getAllAdmin() {
		return this.getAllPublic()
	}

	async create(file: Express.Multer.File) {
		if (!file) {
			throw new BadRequestException('No file provided')
		}

		const image_key = (file as any).key
		const image_url =
			(file as any).location ||
			(image_key ? this.s3Service.getPublicUrl(image_key) : undefined)

		if (!image_url || !image_key) {
			throw new BadRequestException('Failed to upload image to S3')
		}

		const last = await this.bannerModel.findFirst({
			orderBy: { order: 'desc' },
			select: { order: true }
		})
		const nextOrder = (last?.order ?? -1) + 1

		return this.bannerModel.create({
			data: {
				image_url,
				image_key,
				order: nextOrder
			}
		})
	}

	async createFromS3(dto: BannerImageDto) {
		if (!dto?.image_key || !dto?.image_url) {
			throw new BadRequestException('image_key and image_url are required')
		}
		if (!dto.image_key.startsWith('banners/')) {
			throw new BadRequestException('Invalid banner image key')
		}

		const last = await this.bannerModel.findFirst({
			orderBy: { order: 'desc' },
			select: { order: true }
		})
		const nextOrder = (last?.order ?? -1) + 1

		return this.bannerModel.create({
			data: {
				image_url: dto.image_url,
				image_key: dto.image_key,
				order: nextOrder
			}
		})
	}

	async replaceImage(id: string, file: Express.Multer.File) {
		if (!file) {
			throw new BadRequestException('No file provided')
		}

		const existing = await this.bannerModel.findUnique({
			where: { id }
		})
		if (!existing) {
			throw new NotFoundException('Banner not found')
		}

		const newKey = (file as any).key
		const newUrl =
			(file as any).location ||
			(newKey ? this.s3Service.getPublicUrl(newKey) : undefined)

		if (!newUrl || !newKey) {
			throw new BadRequestException('Failed to upload image to S3')
		}

		if (existing.image_key && existing.image_key.startsWith('banners/')) {
			try {
				await this.s3Service.deleteFile(existing.image_key)
			} catch (error) {
				this.logger.error(`Failed to delete old banner image: ${error.message}`)
			}
		}

		return this.bannerModel.update({
			where: { id },
			data: {
				image_url: newUrl,
				image_key: newKey
			}
		})
	}

	async replaceImageFromS3(id: string, dto: BannerImageDto) {
		if (!dto?.image_key || !dto?.image_url) {
			throw new BadRequestException('image_key and image_url are required')
		}
		if (!dto.image_key.startsWith('banners/')) {
			throw new BadRequestException('Invalid banner image key')
		}

		const existing = await this.bannerModel.findUnique({
			where: { id }
		})
		if (!existing) {
			throw new NotFoundException('Banner not found')
		}

		if (existing.image_key && existing.image_key.startsWith('banners/')) {
			try {
				await this.s3Service.deleteFile(existing.image_key)
			} catch (error) {
				this.logger.error(`Failed to delete old banner image: ${error.message}`)
			}
		}

		return this.bannerModel.update({
			where: { id },
			data: {
				image_url: dto.image_url,
				image_key: dto.image_key
			}
		})
	}

	async delete(id: string) {
		const existing = await this.bannerModel.findUnique({
			where: { id }
		})
		if (!existing) {
			throw new NotFoundException('Banner not found')
		}

		await this.bannerModel.delete({ where: { id } })

		if (existing.image_key && existing.image_key.startsWith('banners/')) {
			try {
				await this.s3Service.deleteFile(existing.image_key)
			} catch (error) {
				this.logger.error(`Failed to delete banner image: ${error.message}`)
			}
		}

		return { success: true }
	}

	async reorder(banner_ids: string[]) {
		if (!banner_ids?.length) {
			throw new BadRequestException('banner_ids is required')
		}

		const existing = await this.bannerModel.findMany({
			orderBy: { order: 'asc' }
		})

		if (existing.length !== banner_ids.length) {
			throw new BadRequestException('banner_ids length mismatch')
		}

		const existingSet = new Set(existing.map(b => b.id))
		for (const id of banner_ids) {
			if (!existingSet.has(id)) {
				throw new BadRequestException('Invalid banner id')
			}
		}

		await this.prisma.$transaction(async tx => {
			// Two-phase update to avoid violating @@unique([order])
			// 1) Move all current orders out of the way
			await (tx as any).banner.updateMany({
				data: {
					order: {
						increment: 10000
					}
				}
			})

			// 2) Apply the new order
			for (let index = 0; index < banner_ids.length; index++) {
				await (tx as any).banner.update({
					where: { id: banner_ids[index] },
					data: { order: index }
				})
			}
		})

		return this.getAllAdmin()
	}
}
