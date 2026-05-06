import {
	BadRequestException,
	ForbiddenException,
	Injectable,
	Logger,
	NotFoundException
} from '@nestjs/common'

import { CommentReactionType, OrderStatus } from 'prisma/generated/prisma'

import { PrismaService } from 'src/prisma.service'
import { S3Service } from 'src/s3/s3.service'

import { CreateCommentReplyDto } from './dto/create-comment-reply.dto'
import { CreateCommentDto } from './dto/create-comment.dto'
import { UpdateCommentDto } from './dto/update-comment.dto'
import { returnCommentObject } from './return-comment.object'

@Injectable()
export class CommentService {
	private readonly logger = new Logger(CommentService.name)

	constructor(
		private readonly prisma: PrismaService,
		private readonly s3Service: S3Service
	) {}

	private prependApiUrl(url: string): string {
		if (!url) return url
		if (url.startsWith('http')) return url
		const baseUrl = process.env.SERVER_URL || 'http://localhost:4200'
		return `${baseUrl}${url.startsWith('/') ? '' : '/'}${url}`
	}

	private transformCommentImages(comment: any): any {
		if (!comment.images) return comment
		return {
			...comment,
			images: comment.images.map((img: any) => ({
				...img,
				url: this.prependApiUrl(img.url)
			})),
			replies: comment.replies?.map((reply: any) => ({
				...reply,
				images: reply.images?.map((img: any) => ({
					...img,
					url: this.prependApiUrl(img.url)
				}))
			}))
		}
	}

	async create(dto: CreateCommentDto, user_id: string) {
		// Check if product exists
		const product = await this.prisma.product.findUnique({
			where: { id: dto.product_id }
		})

		if (!product) {
			throw new NotFoundException('Product not found')
		}

		// Root reviews: user must have COMPLETED order containing this product
		const hasCompletedPurchase = await this.prisma.order.findFirst({
			where: {
				user_id,
				status: OrderStatus.COMPLETED,
				items: {
					some: {
						product_id: dto.product_id
					}
				}
			}
		})

		if (!hasCompletedPurchase) {
			throw new ForbiddenException(
				'You can only review products from completed orders'
			)
		}

		// Max 3 root reviews per user per product
		const existingRootCount = await this.prisma.comment.count({
			where: {
				user_id,
				product_id: dto.product_id,
				parent_id: null
			}
		})
		if (existingRootCount >= 3) {
			throw new BadRequestException(
				'You can leave up to 3 reviews for this product'
			)
		}

		const comment = await this.prisma.comment.create({
			data: {
				...dto,
				user_id
			},
			select: returnCommentObject
		})

		// Update product rating
		await this.updateProductRating(dto.product_id)

		return comment
	}

	async createReply(dto: CreateCommentReplyDto, user_id: string) {
		const parent = await this.prisma.comment.findUnique({
			where: { id: dto.parent_id },
			select: { id: true, product_id: true }
		})
		if (!parent) {
			throw new NotFoundException('Parent comment not found')
		}

		const reply = await this.prisma.comment.create({
			data: {
				content: dto.content,
				rating: 0,
				user_id,
				product_id: parent.product_id,
				parent_id: parent.id
			},
			select: returnCommentObject
		})

		return this.transformCommentImages(reply)
	}

	async addImages(comment_id: string, user_id: string, image_urls: string[]) {
		if (!image_urls?.length) {
			throw new BadRequestException('At least one image is required')
		}
		if (image_urls.length > 3) {
			throw new BadRequestException('You can upload up to 3 images')
		}

		const comment = await this.prisma.comment.findUnique({
			where: { id: comment_id },
			select: { id: true, user_id: true }
		})
		if (!comment) {
			throw new NotFoundException('Comment not found')
		}
		if (comment.user_id !== user_id) {
			throw new ForbiddenException(
				'You can only add images to your own comment'
			)
		}

		const existingCount = await (this.prisma as any).commentImage.count({
			where: { comment_id }
		})
		if (existingCount + image_urls.length > 3) {
			throw new BadRequestException('You can upload up to 3 images')
		}

		await (this.prisma as any).commentImage.createMany({
			data: image_urls.map(url => ({
				comment_id,
				url
			}))
		})

		return this.prisma.comment.findUnique({
			where: { id: comment_id },
			select: returnCommentObject
		})
	}

	async deleteCommentImage(commentId: string, imageId: string, userId: string) {
		// Verify comment ownership
		const comment = await this.prisma.comment.findUnique({
			where: { id: commentId },
			select: { id: true, user_id: true }
		})
		if (!comment) {
			throw new NotFoundException('Comment not found')
		}
		if (comment.user_id !== userId) {
			throw new ForbiddenException(
				'You can only delete images from your own comment'
			)
		}

		// Find the image to delete
		const commentImage = await (this.prisma as any).commentImage.findUnique({
			where: { id: imageId }
		})
		if (!commentImage) {
			throw new NotFoundException('Image not found')
		}
		if (commentImage.comment_id !== commentId) {
			throw new ForbiddenException(
				'This image does not belong to the specified comment'
			)
		}

		// Delete from S3 if it's an S3 URL
		if (commentImage.url && commentImage.url.startsWith('https://')) {
			try {
				const key = this.s3Service.extractKeyFromUrl(commentImage.url)
				if (key && key.startsWith('comments/')) {
					await this.s3Service.deleteFile(key)
					this.logger.log(`Deleted comment image from S3: ${key}`)
				}
			} catch (error) {
				this.logger.error(
					`Failed to delete comment image from S3: ${error.message}`
				)
				// Continue even if S3 deletion fails
			}
		}

		// Delete from database
		await (this.prisma as any).commentImage.delete({
			where: { id: imageId }
		})

		return { message: 'Image deleted successfully' }
	}

	async replaceCommentImage(
		commentId: string,
		imageId: string,
		userId: string,
		newImageUrl: string
	) {
		if (!newImageUrl) {
			throw new BadRequestException('New image URL is required')
		}

		// Verify comment ownership
		const comment = await this.prisma.comment.findUnique({
			where: { id: commentId },
			select: { id: true, user_id: true }
		})
		if (!comment) {
			throw new NotFoundException('Comment not found')
		}
		if (comment.user_id !== userId) {
			throw new ForbiddenException(
				'You can only replace images in your own comment'
			)
		}

		// Find the existing image
		const existingImage = await (this.prisma as any).commentImage.findUnique({
			where: { id: imageId }
		})
		if (!existingImage) {
			throw new NotFoundException('Image not found')
		}
		if (existingImage.comment_id !== commentId) {
			throw new ForbiddenException(
				'This image does not belong to the specified comment'
			)
		}

		// Delete old image from S3 if it's an S3 URL
		if (existingImage.url && existingImage.url.startsWith('https://')) {
			try {
				const key = this.s3Service.extractKeyFromUrl(existingImage.url)
				if (key && key.startsWith('comments/')) {
					await this.s3Service.deleteFile(key)
					this.logger.log(`Deleted old comment image from S3: ${key}`)
				}
			} catch (error) {
				this.logger.error(
					`Failed to delete old comment image from S3: ${error.message}`
				)
				// Continue even if S3 deletion fails
			}
		}

		// Update with new image URL
		const updatedImage = await (this.prisma as any).commentImage.update({
			where: { id: imageId },
			data: { url: newImageUrl }
		})

		this.logger.log(
			`Replaced comment image ${imageId} with new URL: ${newImageUrl}`
		)

		return updatedImage
	}

	async setReaction(
		comment_id: string,
		user_id: string,
		type: CommentReactionType
	) {
		const comment = await this.prisma.comment.findUnique({
			where: { id: comment_id },
			select: { id: true }
		})
		if (!comment) {
			throw new NotFoundException('Comment not found')
		}

		const existing = await (this.prisma as any).commentReaction.findUnique({
			where: {
				user_id_comment_id: { user_id, comment_id }
			}
		})

		// Toggle off if same reaction is sent twice
		if (existing?.type === type) {
			await (this.prisma as any).commentReaction.delete({
				where: { user_id_comment_id: { user_id, comment_id } }
			})
			return { removed: true }
		}

		await (this.prisma as any).commentReaction.upsert({
			where: {
				user_id_comment_id: { user_id, comment_id }
			},
			update: { type },
			create: { user_id, comment_id, type }
		})

		return { ok: true }
	}

	async getByProductId(productId: string) {
		const comments = await this.prisma.comment.findMany({
			where: { product_id: productId, parent_id: null },
			orderBy: { created_at: 'desc' },
			select: returnCommentObject
		})
		return comments.map(comment => this.transformCommentImages(comment))
	}

	async update(id: string, dto: UpdateCommentDto, user_id: string) {
		const comment = await this.prisma.comment.findUnique({
			where: { id }
		})

		if (!comment) {
			throw new NotFoundException('Comment not found')
		}

		if (comment.user_id !== user_id) {
			throw new ForbiddenException('You can only edit your own comments')
		}

		// If it's a root review, require completed order to edit as well
		if (!comment.parent_id) {
			const hasCompletedPurchase = await this.prisma.order.findFirst({
				where: {
					user_id,
					status: OrderStatus.COMPLETED,
					items: {
						some: {
							product_id: comment.product_id
						}
					}
				}
			})
			if (!hasCompletedPurchase) {
				throw new ForbiddenException(
					'You can only edit reviews for completed orders'
				)
			}
		}

		const updatedComment = await this.prisma.comment.update({
			where: { id },
			data: dto,
			select: returnCommentObject
		})

		// Update product rating only for root reviews
		if (!comment.parent_id) {
			await this.updateProductRating(comment.product_id)
		}

		return updatedComment
	}

	async delete(id: string, user_id: string) {
		const comment = await this.prisma.comment.findUnique({
			where: { id }
		})

		if (!comment) {
			throw new NotFoundException('Comment not found')
		}

		if (comment.user_id !== user_id) {
			throw new ForbiddenException('You can only delete your own comments')
		}

		// If it's a root review, require completed order to delete as well
		if (!comment.parent_id) {
			const hasCompletedPurchase = await this.prisma.order.findFirst({
				where: {
					user_id,
					status: OrderStatus.COMPLETED,
					items: {
						some: {
							product_id: comment.product_id
						}
					}
				}
			})
			if (!hasCompletedPurchase) {
				throw new ForbiddenException(
					'You can only delete reviews for completed orders'
				)
			}
		}

		await this.prisma.comment.delete({
			where: { id }
		})

		// Update product rating only for root reviews
		if (!comment.parent_id) {
			await this.updateProductRating(comment.product_id)
		}

		return { message: 'Comment deleted successfully' }
	}

	async getUserComments(user_id: string) {
		const comments = await this.prisma.comment.findMany({
			where: { user_id },
			select: {
				...returnCommentObject,
				product: {
					select: {
						id: true,
						title: true,
						images: {
							select: { id: true, url: true, order: true },
							orderBy: { order: 'asc' },
							take: 1
						}
					}
				}
			},
			orderBy: { created_at: 'desc' }
		})

		return comments
	}

	async recalculateProductRating(product_id: string) {
		await this.updateProductRating(product_id)
		return { message: 'Product rating recalculated successfully' }
	}

	private async updateProductRating(product_id: string) {
		const [productAgg, globalAgg] = await this.prisma.$transaction([
			this.prisma.comment.aggregate({
				where: {
					product_id,
					parent_id: null
				},
				_count: { _all: true },
				_avg: { rating: true }
			}),
			this.prisma.comment.aggregate({
				where: {
					parent_id: null
				},
				_avg: { rating: true }
			})
		])

		const v = productAgg._count._all
		const R = productAgg._avg.rating ?? 0
		const C = globalAgg._avg.rating ?? 0
		const m = 10

		if (v === 0) {
			await this.prisma.product.update({
				where: { id: product_id },
				data: { rating: 0, reviews_count: 0, popularity_score: 0 } as any
			})
			return
		}

		const averageRating = Number(R.toFixed(1))
		const score = (v / (v + m)) * R + (m / (v + m)) * C
		const popularityScore = Number(score.toFixed(4))

		await this.prisma.product.update({
			where: { id: product_id },
			data: {
				rating: averageRating,
				reviews_count: v,
				popularity_score: popularityScore
			} as any
		})
	}
}
