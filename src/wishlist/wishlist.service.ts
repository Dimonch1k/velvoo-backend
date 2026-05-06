import {
	BadRequestException,
	Injectable,
	NotFoundException
} from '@nestjs/common'
import { ConfigService } from '@nestjs/config'

import { Variable } from 'src/auth/enums/env.enum'
import { PrismaService } from 'src/prisma.service'
import { returnProductObject } from 'src/product/return-product.object'

@Injectable()
export class WishlistService {
	constructor(
		private readonly prisma: PrismaService,
		private readonly configService: ConfigService
	) {}

	async getWishlists(user_id: string) {
		const wishlists = await this.prisma.wishlist.findMany({
			where: { user_id },
			orderBy: [{ is_default: 'desc' }, { created_at: 'asc' }],
			include: {
				_count: {
					select: {
						items: true
					}
				}
			}
		})

		return wishlists
	}

	async getWishlistById(user_id: string, wishlist_id: string) {
		const wishlist = await this.prisma.wishlist.findFirst({
			where: { id: wishlist_id, user_id },
			include: {
				items: {
					orderBy: { created_at: 'desc' },
					include: {
						product: {
							select: returnProductObject
						}
					}
				}
			}
		})

		if (!wishlist) {
			throw new NotFoundException('Wishlist not found')
		}

		return {
			...wishlist,
			items: wishlist.items.map(item => ({
				...item,
				product: this.transformProductWithFullImageUrl(item.product)
			}))
		}
	}

	async createWishlist(user_id: string, name: string) {
		const existingWishlist = await this.prisma.wishlist.findFirst({
			where: {
				user_id,
				name
			}
		})

		if (existingWishlist) {
			throw new BadRequestException('Wishlist with this name already exists')
		}

		const created = await this.prisma.wishlist.create({
			data: {
				user_id,
				name
			}
		})

		if (!created) {
			throw new BadRequestException('Failed to create wishlist')
		}

		return created
	}

	async updateWishlist(user_id: string, wishlist_id: string, name?: string) {
		const existingWishlist = await this.prisma.wishlist.findFirst({
			where: {
				user_id,
				name,
				id: { not: wishlist_id }
			}
		})

		if (existingWishlist) {
			throw new BadRequestException('Wishlist with this name already exists')
		}

		const wishlist = await this.prisma.wishlist.findFirst({
			where: { id: wishlist_id, user_id }
		})

		if (!wishlist) {
			throw new NotFoundException('Wishlist not found')
		}

		const updated = await this.prisma.wishlist.update({
			where: { id: wishlist.id },
			data: {
				...(name ? { name } : {})
			}
		})

		if (!updated) {
			throw new BadRequestException('Failed to update wishlist')
		}

		return updated
	}

	async deleteWishlist(user_id: string, wishlist_id: string) {
		const wishlist = await this.prisma.wishlist.findFirst({
			where: { id: wishlist_id, user_id },
			include: {
				items: true
			}
		})

		if (!wishlist) {
			throw new NotFoundException('Wishlist not found')
		}

		if (wishlist.is_default) {
			throw new BadRequestException('Cannot delete default wishlist')
		}

		if (wishlist.items.length > 0) {
			const defaultWishlist = await this.getDefaultWishlist(user_id)

			// Move items to default wishlist
			const result = await this.prisma.wishlistItem.updateMany({
				where: { wishlist_id },
				data: { wishlist_id: defaultWishlist.id }
			})

			if (result.count === 0) {
				throw new BadRequestException(
					'Failed to move items to default wishlist'
				)
			}
		}

		await this.prisma.wishlist.delete({ where: { id: wishlist.id } })

		return { success: true }
	}

	async addProductToWishlist(
		user_id: string,
		wishlist_id: string,
		product_id: string
	) {
		const wishlist = await this.prisma.wishlist.findFirst({
			where: { id: wishlist_id, user_id }
		})

		if (!wishlist) {
			throw new NotFoundException('Wishlist not found')
		}

		const item = await this.prisma.wishlistItem.upsert({
			where: {
				wishlist_id_product_id: {
					wishlist_id,
					product_id
				}
			},
			update: {},
			create: {
				wishlist_id,
				product_id
			}
		})

		return item
	}

	async removeProductFromWishlist(
		user_id: string,
		wishlist_id: string,
		product_id: string
	) {
		const wishlist = await this.prisma.wishlist.findFirst({
			where: { id: wishlist_id, user_id }
		})

		if (!wishlist) {
			throw new NotFoundException('Wishlist not found')
		}

		await this.prisma.wishlistItem.delete({
			where: {
				wishlist_id_product_id: {
					wishlist_id,
					product_id
				}
			}
		})

		return { success: true }
	}

	async moveProductToWishlist(
		user_id: string,
		product_id: string,
		to_wishlist_id: string
	) {
		const targetWishlist = await this.prisma.wishlist.findFirst({
			where: { id: to_wishlist_id, user_id }
		})

		if (!targetWishlist) {
			throw new NotFoundException('Wishlist not found')
		}

		await this.prisma.wishlistItem.deleteMany({
			where: {
				product_id,
				wishlist: {
					user_id
				}
			}
		})

		await this.prisma.wishlistItem.upsert({
			where: {
				wishlist_id_product_id: {
					wishlist_id: targetWishlist.id,
					product_id
				}
			},
			update: {},
			create: {
				wishlist_id: targetWishlist.id,
				product_id
			}
		})

		return { success: true }
	}

	async toggleDefault(user_id: string, product_id: string) {
		const existing = await this.prisma.wishlistItem.findFirst({
			where: {
				product_id,
				wishlist: { user_id }
			},
			select: { id: true }
		})

		if (existing) {
			await this.prisma.wishlistItem.deleteMany({
				where: {
					product_id,
					wishlist: { user_id }
				}
			})

			return { isLiked: false }
		}

		const defaultWishlist = await this.getDefaultWishlist(user_id)

		await this.prisma.wishlistItem.upsert({
			where: {
				wishlist_id_product_id: {
					wishlist_id: defaultWishlist.id,
					product_id
				}
			},
			update: {},
			create: {
				wishlist_id: defaultWishlist.id,
				product_id
			}
		})

		return { isLiked: true, wishlist_id: defaultWishlist.id }
	}

	private async getDefaultWishlist(user_id: string) {
		let wishlist = await this.prisma.wishlist.findFirst({
			where: {
				user_id,
				is_default: true
			}
		})

		if (!wishlist) {
			wishlist = await this.prisma.wishlist.create({
				data: {
					user_id,
					name: 'Favorites',
					is_default: true
				}
			})
		}

		return wishlist
	}

	private transformProductWithFullImageUrl(product: any) {
		const serverUrl = this.configService.get(Variable.SERVER_URL)
		if (!serverUrl) return product

		return {
			...product,
			images: Array.isArray(product.images)
				? product.images.map((img: any) => ({
						...img,
						url: img.url.startsWith('http') ? img.url : `${serverUrl}${img.url}`
					}))
				: product.images
		}
	}
}
