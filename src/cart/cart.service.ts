import {
	BadRequestException,
	Injectable,
	NotFoundException
} from '@nestjs/common'
import { ConfigService } from '@nestjs/config'

import { Variable } from '../auth/enums/env.enum'
import { PrismaService } from '../prisma.service'
import { AddToCartDto } from './dto/add-to-cart.dto'
import { UpdateCartItemDto } from './dto/update-cart-item.dto'
import { returnCartObject } from './return-cart.object'

@Injectable()
export class CartService {
	constructor(
		private readonly prisma: PrismaService,
		private readonly configService: ConfigService
	) {}

	async getCart(user_id: string) {
		let cart = await this.prisma.cart.findUnique({
			where: { user_id },
			select: returnCartObject
		})

		if (!cart) {
			cart = await this.prisma.cart.create({
				data: { user_id },
				select: returnCartObject
			})
		}

		const transformedCart = this.transformCartWithFullImageUrls(cart)
		const total_amount = transformedCart.items.reduce(
			(sum, item) => sum + item.product.price * item.quantity,
			0
		)

		return {
			...transformedCart,
			total_amount
		}
	}

	async addToCart(user_id: string, dto: AddToCartDto) {
		const product = await this.prisma.product.findUnique({
			where: { id: dto.product_id },
			select: { id: true, quantity: true, title: true }
		})

		if (!product) {
			throw new NotFoundException('Product not found')
		}

		if (product.quantity < dto.quantity) {
			throw new BadRequestException(
				`Not enough items in stock. Available: ${product.quantity}`
			)
		}

		let cart = await this.prisma.cart.findUnique({
			where: { user_id },
			select: { id: true }
		})

		if (!cart) {
			cart = await this.prisma.cart.create({
				data: { user_id },
				select: { id: true }
			})
		}

		const existingItem = await this.prisma.cartItem.findFirst({
			where: {
				cart_id: cart.id,
				product_id: dto.product_id
			}
		})

		if (existingItem) {
			const newQuantity = existingItem.quantity + dto.quantity

			if (product.quantity < newQuantity) {
				throw new BadRequestException(
					`Not enough items in stock. Available: ${product.quantity}, in cart: ${existingItem.quantity}`
				)
			}

			const updatedItem = await this.prisma.cartItem.update({
				where: { id: existingItem.id },
				data: { quantity: newQuantity }
			})

			if (!updatedItem) {
				throw new BadRequestException('Failed to change item quantity')
			}
		} else {
			const createdItem = await this.prisma.cartItem.create({
				data: {
					cart_id: cart.id,
					product_id: dto.product_id,
					quantity: dto.quantity
				}
			})

			if (!createdItem) {
				throw new BadRequestException('Failed to add item to cart')
			}
		}
	}

	async updateCartItem(
		user_id: string,
		cartItemId: string,
		dto: UpdateCartItemDto
	) {
		const cartItem = await this.prisma.cartItem.findUnique({
			where: { id: cartItemId },
			include: {
				cart: { select: { user_id: true } },
				product: { select: { quantity: true, title: true } }
			}
		})

		if (!cartItem) {
			throw new NotFoundException('Item not found in cart')
		}

		if (cartItem.cart.user_id !== user_id) {
			throw new BadRequestException('You cannot modify this item')
		}

		if (cartItem.product.quantity < dto.quantity) {
			throw new BadRequestException(
				`Not enough items in stock. Available: ${cartItem.product.quantity}`
			)
		}

		const updatedItem = await this.prisma.cartItem.update({
			where: { id: cartItemId },
			data: { quantity: dto.quantity }
		})

		if (!updatedItem) {
			throw new BadRequestException('Failed to change item quantity')
		}
	}

	async removeCartItem(user_id: string, cartItemId: string) {
		const cartItem = await this.prisma.cartItem.findUnique({
			where: { id: cartItemId },
			include: {
				cart: { select: { user_id: true } }
			}
		})

		if (!cartItem) {
			throw new NotFoundException('Item not found in cart')
		}

		if (cartItem.cart.user_id !== user_id) {
			throw new BadRequestException('You cannot delete this item')
		}

		const deletedItem = await this.prisma.cartItem.delete({
			where: { id: cartItemId }
		})

		if (!deletedItem) {
			throw new BadRequestException('Failed to delete item')
		}
	}

	async clearCart(user_id: string) {
		const cart = await this.prisma.cart.findUnique({
			where: { user_id },
			select: { id: true }
		})

		if (!cart) return

		const deletedItems = await this.prisma.cartItem.deleteMany({
			where: { cart_id: cart.id }
		})

		if (!deletedItems) {
			throw new BadRequestException('Failed to clear cart')
		}
	}

	private transformCartWithFullImageUrls(cart: any) {
		const serverUrl = this.configService.get(Variable.SERVER_URL)

		return {
			...cart,
			items: cart.items.map((item: any) => ({
				...item,
				product: {
					...item.product,
					images: Array.isArray(item.product.images)
						? item.product.images.map((img: any) => ({
								...img,
								url: img.url?.startsWith('http')
									? img.url
									: `${serverUrl}${img.url}`
							}))
						: item.product.images
				}
			}))
		}
	}
}
