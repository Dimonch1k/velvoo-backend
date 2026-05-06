import {
	BadRequestException,
	ForbiddenException,
	Injectable,
	NotFoundException
} from '@nestjs/common'
import { ConfigService } from '@nestjs/config'

import { OrderStatus, PaymentMethod } from 'prisma/generated/prisma'

import { PaginationDto } from 'src/pagination/pagination.dto'
import { PaginationService } from 'src/pagination/pagination.service'
import { PrismaService } from 'src/prisma.service'

import { Variable } from '../auth/enums/env.enum'
import { CreateOrderDto } from './dto/create-order.dto'
import { GetAllOrderDto } from './dto/get-all-order.dto'
import { UpdateOrderStatusDto } from './dto/update-order-status.dto'
import { returnOrderObject } from './return-order.object'

@Injectable()
export class OrderService {
	constructor(
		private readonly prisma: PrismaService,
		private readonly configService: ConfigService,
		private readonly paginationService: PaginationService
	) {}

	async create(dto: CreateOrderDto, user_id: string) {
		// Validate all products exist and have sufficient quantity
		const product_ids = dto.items.map(item => item.product_id)

		const products = await this.prisma.product.findMany({
			where: { id: { in: product_ids } },
			select: {
				id: true,
				price: true,
				quantity: true,
				title: true,
				seller_id: true
			}
		})

		if (products.length !== dto.items.length) {
			throw new BadRequestException('Some products not found')
		}

		// Validate quantity and calculate total
		let calculatedTotal = 0
		const insufficientStock: string[] = []

		for (const item of dto.items) {
			const product = products.find(p => p.id === item.product_id)
			if (!product) continue

			if (product.quantity < item.quantity) {
				insufficientStock.push(product.title)
			}

			calculatedTotal += product.price * item.quantity
		}

		if (insufficientStock.length > 0) {
			throw new BadRequestException(
				`Not enough stock: ${insufficientStock.join(', ')}`
			)
		}

		if (Math.abs(calculatedTotal - dto.total_amount) > 1) {
			throw new BadRequestException('Invalid total order amount')
		}

		// Group items by seller_id (one order per seller)
		const itemsBySeller = new Map<string, CreateOrderDto['items']>()
		for (const item of dto.items) {
			const product = products.find(p => p.id === item.product_id)
			if (!product) continue

			const seller_id = (product as any).seller_id as string
			const list = itemsBySeller.get(seller_id) ?? []
			list.push(item)
			itemsBySeller.set(seller_id, list)
		}

		const createdOrderIds: string[] = []
		const awaitingPaymentStatus: any = 'AWAITING_PAYMENT'
		const pendingStatus: any = 'PENDING'

		// Create orders in transaction
		await this.prisma.$transaction(async tx => {
			// Decrement product quantities
			for (const item of dto.items) {
				const updatedProduct = await tx.product.update({
					where: { id: item.product_id },
					data: { quantity: { decrement: item.quantity } }
				})

				if (!updatedProduct) {
					throw new BadRequestException('Failed to change product quantity')
				}
			}

			for (const [seller_id, items] of itemsBySeller.entries()) {
				let sellerTotal = 0
				for (const item of items) {
					const product = products.find(p => p.id === item.product_id)
					sellerTotal += product!.price * item.quantity
				}

				const status: any =
					dto.payment_method === PaymentMethod.STRIPE
						? awaitingPaymentStatus
						: pendingStatus

				const createdOrder = await tx.order.create({
					data: {
						user_id,
						seller_id,
						total_amount: sellerTotal,
						status,
						delivery_provider: dto.delivery_provider,
						delivery_city: dto.delivery_city,
						delivery_postal_code: dto.delivery_postal_code,
						delivery_post_office_number: dto.delivery_post_office_number,
						recipient_first_name: dto.recipient_first_name,
						recipient_last_name: dto.recipient_last_name,
						recipient_phone: dto.recipient_phone,
						payment_method: dto.payment_method,
						items: {
							create: items.map(item => {
								const product = products.find(p => p.id === item.product_id)
								return {
									product_id: item.product_id,
									quantity: item.quantity,
									price: product!.price
								}
							})
						}
					} as any
				})

				if (!createdOrder) {
					throw new BadRequestException('Failed to create order')
				}

				createdOrderIds.push(createdOrder.id)
			}
		})

		return {
			order_ids: createdOrderIds
		}
	}

	async getAll(paginationDto: GetAllOrderDto) {
		const { skip, take, page, limit } = this.paginationService.getPagination(
			paginationDto,
			20
		)

		const [orders, total] = await Promise.all([
			this.prisma.order.findMany({
				where: {
					user: {
						first_name: {
							contains: paginationDto.search,
							mode: 'insensitive'
						},
						last_name: {
							contains: paginationDto.search,
							mode: 'insensitive'
						}
					}
				},
				skip,
				take,
				orderBy: { created_at: 'desc' },
				select: returnOrderObject
			}),
			this.prisma.order.count({
				where: {
					user: {
						first_name: {
							contains: paginationDto.search,
							mode: 'insensitive'
						},
						last_name: {
							contains: paginationDto.search,
							mode: 'insensitive'
						}
					}
				}
			})
		])

		const transformedOrders = orders.map(o =>
			this.transformOrderWithFullImageUrl(o)
		)

		return this.paginationService.createPaginatedResponse(
			transformedOrders,
			page,
			limit,
			total
		)
	}

	async getById(id: string) {
		const order = await this.prisma.order.findUnique({
			where: { id },
			select: returnOrderObject
		})

		if (!order) throw new NotFoundException('Order not found')

		return this.transformOrderWithFullImageUrl(order)
	}

	async getUserOrders(user_id: string, paginationDto: GetAllOrderDto) {
		const { skip, take, page, limit } = this.paginationService.getPagination(
			paginationDto,
			20
		)

		const [orders, total] = await Promise.all([
			this.prisma.order.findMany({
				where: { user_id },
				skip,
				take,
				orderBy: { created_at: 'desc' },
				select: returnOrderObject
			}),
			this.prisma.order.count({
				where: { user_id }
			})
		])

		const transformedOrders = orders.map(o =>
			this.transformOrderWithFullImageUrl(o)
		)

		return this.paginationService.createPaginatedResponse(
			transformedOrders,
			page,
			limit,
			total
		)
	}

	async getUserOrder(orderId: string, user_id: string) {
		const order = await this.prisma.order.findUnique({
			where: { id: orderId },
			select: returnOrderObject
		})

		if (!order) {
			throw new NotFoundException('Order not found')
		}

		if (order.user.id !== user_id) {
			throw new ForbiddenException('You do not have access to this order')
		}

		return this.transformOrderWithFullImageUrl(order)
	}

	async updateStatus(orderId: string, dto: UpdateOrderStatusDto) {
		const order = await this.prisma.order.findUnique({
			where: { id: orderId },
			select: { id: true, status: true }
		})

		if (!order) {
			throw new NotFoundException('Order not found')
		}

		// Prevent status changes for completed or cancelled orders
		if (
			order.status === OrderStatus.COMPLETED ||
			order.status === OrderStatus.CANCELLED
		) {
			throw new BadRequestException(
				`Cannot change status of a completed or cancelled order`
			)
		}

		// Prevent direct cancellation through status update
		if (dto.status === OrderStatus.CANCELLED) {
			throw new BadRequestException('Use separate endpoint to cancel order')
		}

		const updatedOrder = await this.prisma.order.update({
			where: { id: orderId },
			data: { status: dto.status }
		})

		if (!updatedOrder) {
			throw new BadRequestException('Failed to update order status')
		}
	}

	async cancelOrder(orderId: string, user_id?: string) {
		const order = await this.prisma.order.findUnique({
			where: { id: orderId },
			include: {
				items: {
					select: {
						product_id: true,
						quantity: true
					}
				}
			}
		})

		if (!order) {
			throw new NotFoundException('Order not found')
		}

		// Check permissions (user can only cancel their own orders)
		if (user_id && order.user_id !== user_id) {
			throw new ForbiddenException('You do not have access to this order')
		}

		// Can only cancel pending or paid orders
		if (
			order.status === OrderStatus.COMPLETED ||
			order.status === OrderStatus.CANCELLED ||
			order.status === OrderStatus.SHIPPED
		) {
			throw new BadRequestException(
				`Cannot cancel order with status: ${order.status}`
			)
		}

		// Cancel order and restore product quantities
		await this.prisma.$transaction(async tx => {
			// Restore product quantities
			for (const item of order.items) {
				const updatedProduct = await tx.product.update({
					where: { id: item.product_id },
					data: { quantity: { increment: item.quantity } }
				})

				if (!updatedProduct) {
					throw new BadRequestException('Failed to change product quantity')
				}
			}

			// Update order status
			const updatedOrder = await tx.order.update({
				where: { id: orderId },
				data: { status: OrderStatus.CANCELLED }
			})

			if (!updatedOrder) {
				throw new BadRequestException('Failed to update order status')
			}
		})
	}

	private transformOrderWithFullImageUrl(order: any) {
		const serverUrl = this.configService.get(Variable.SERVER_URL)

		return {
			...order,
			items: order.items.map(item => ({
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

	// Seller functions

	async getSellerOrders(seller_id: string, paginationDto: PaginationDto) {
		const { skip, take, page, limit } = this.paginationService.getPagination(
			paginationDto,
			20
		)

		const whereClause = {
			OR: [
				{ seller_id },
				{
					seller_id: null,
					items: {
						every: {
							product: {
								seller_id
							}
						}
					}
				}
			]
		} as any

		const [ordersRaw, total] = await Promise.all([
			this.prisma.order.findMany({
				where: whereClause,
				take,
				skip,
				orderBy: { created_at: 'desc' },
				select: returnOrderObject
			}),
			this.prisma.order.count({
				where: whereClause
			})
		])

		const transformedOrders = ordersRaw.map(o =>
			this.transformOrderWithFullImageUrl(o)
		)

		return this.paginationService.createPaginatedResponse(
			transformedOrders,
			page,
			limit,
			total
		)
	}

	async getSellerOrder(orderId: string, seller_id: string) {
		const order = await this.prisma.order.findUnique({
			where: { id: orderId },
			select: returnOrderObject
		})

		if (!order) throw new NotFoundException('Order not found')

		const hasDirectSellerMatch = order.seller_id === seller_id
		const legacyAllItemsBelong =
			order.seller_id === null
				? order.items.every(
						item =>
							(item as any).product &&
							(item as any).product.seller.id === seller_id
					)
				: false

		if (!hasDirectSellerMatch && !legacyAllItemsBelong) {
			throw new ForbiddenException('You do not have access to this order')
		}

		return this.transformOrderWithFullImageUrl(order)
	}

	async updateStatusBySeller(
		orderId: string,
		seller_id: string,
		dto: UpdateOrderStatusDto
	) {
		const order = await this.prisma.order.findUnique({
			where: { id: orderId },
			include: {
				items: {
					select: {
						product: {
							select: { seller_id: true }
						}
					}
				}
			}
		})

		if (!order) throw new NotFoundException('Order not found')

		const hasDirectSellerMatch = order.seller_id === seller_id
		const legacyAllItemsBelong =
			order.seller_id === null &&
			order.items.every(i => i.product.seller_id === seller_id)
		if (!hasDirectSellerMatch && !legacyAllItemsBelong) {
			throw new ForbiddenException('You do not have access to this order')
		}

		if (
			order.status === OrderStatus.COMPLETED ||
			order.status === OrderStatus.CANCELLED
		) {
			throw new BadRequestException(
				'Cannot change status of a completed or cancelled order'
			)
		}

		if (dto.status === OrderStatus.CANCELLED) {
			throw new BadRequestException('Use separate endpoint to cancel order')
		}

		const updatedOrder = await this.prisma.order.update({
			where: { id: orderId },
			data: { status: dto.status }
		})

		if (!updatedOrder) {
			throw new BadRequestException('Failed to update order status')
		}
	}

	async cancelOrderBySeller(orderId: string, seller_id: string) {
		const order = await this.prisma.order.findUnique({
			where: { id: orderId },
			include: {
				items: {
					select: {
						product_id: true,
						quantity: true,
						product: { select: { seller_id: true } }
					}
				}
			}
		})

		if (!order) throw new NotFoundException('Order not found')

		const hasDirectSellerMatch = order.seller_id === seller_id
		const legacyAllItemsBelong =
			order.seller_id === null &&
			order.items.every(i => i.product?.seller_id === seller_id)
		if (!hasDirectSellerMatch && !legacyAllItemsBelong) {
			throw new ForbiddenException('You do not have access to this order')
		}

		if (
			order.status === OrderStatus.COMPLETED ||
			order.status === OrderStatus.CANCELLED ||
			order.status === OrderStatus.SHIPPED
		) {
			throw new BadRequestException(
				`Cannot cancel order with status: ${order.status}`
			)
		}

		await this.prisma.$transaction(async tx => {
			for (const item of order.items) {
				const updatedProduct = await tx.product.update({
					where: { id: item.product_id },
					data: { quantity: { increment: item.quantity } }
				})

				if (!updatedProduct) {
					throw new BadRequestException('Failed to change product quantity')
				}
			}

			const updatedOrder = await tx.order.update({
				where: { id: orderId },
				data: { status: OrderStatus.CANCELLED }
			})

			if (!updatedOrder) {
				throw new BadRequestException('Failed to update order status')
			}
		})
	}
}
