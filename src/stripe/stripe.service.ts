import {
	BadRequestException,
	Injectable,
	NotFoundException,
	ServiceUnavailableException
} from '@nestjs/common'
import { ConfigService } from '@nestjs/config'
import Stripe from 'stripe'

import {
	OrderStatus,
	PaymentMethod,
	PaymentStatus
} from 'prisma/generated/prisma'

import { Variable } from 'src/auth/enums/env.enum'
import { PrismaService } from 'src/prisma.service'

@Injectable()
export class StripeService {
	private readonly stripe: Stripe

	constructor(
		private readonly prisma: PrismaService,
		private readonly configService: ConfigService
	) {
		const secretKey = this.configService.get<string>(Variable.STRIPE_SECRET_KEY)
		if (!secretKey) {
			throw new Error('STRIPE_SECRET_KEY is not set')
		}

		this.stripe = new Stripe(secretKey)
	}

	async createCheckoutSession(order_ids: string[], user_id: string) {
		if (!order_ids?.length) {
			throw new BadRequestException('order_ids is required')
		}

		const orders = await this.prisma.order.findMany({
			where: { id: { in: order_ids }, user_id },
			select: {
				id: true,
				total_amount: true,
				status: true,
				payment_method: true
			}
		})

		if (orders.length !== order_ids.length) {
			throw new NotFoundException('Some orders not found')
		}

		const total = orders.reduce((sum, o) => sum + o.total_amount, 0)
		if (total <= 0) {
			throw new BadRequestException('Invalid total amount')
		}

		const invalidOrders = orders.filter(
			o =>
				o.status !== OrderStatus.AWAITING_PAYMENT ||
				o.payment_method !== PaymentMethod.STRIPE
		)
		if (invalidOrders.length) {
			throw new BadRequestException(
				'Some orders are not eligible for Stripe payment'
			)
		}

		const frontendUrl = this.configService.get<string>(Variable.FRONTEND_URL)
		if (!frontendUrl) {
			throw new Error('FRONTEND_URL is not set')
		}

		const createdOrderIds = orders.map(o => o.id).join(',')
		const success_url = `${frontendUrl}/checkout/stripe-success?createdOrderIds=${createdOrderIds}&payment=stripe_success`
		const cancel_url = `${frontendUrl}/checkout?createdOrderIds=${createdOrderIds}&payment=stripe_cancel`

		let session: Stripe.Checkout.Session
		try {
			session = await this.stripe.checkout.sessions.create({
				mode: 'payment',
				line_items: [
					{
						price_data: {
							currency: 'usd',
							product_data: {
								name: 'Marketplace order'
							},
							unit_amount: Math.round(total * 100)
						},
						quantity: 1
					}
				],
				success_url,
				cancel_url,
				metadata: {
					order_ids: orders.map(o => o.id).join(','),
					user_id
				}
			})
		} catch (e: any) {
			const isProd =
				this.configService.get<string>(Variable.NODE_ENV) ===
				Variable.PRODUCTION
			const stripeMessage =
				e?.raw?.message || e?.message || 'Unknown Stripe error during checkout'

			console.error('Stripe checkout session creation failed', {
				message: e?.message,
				type: e?.type,
				code: e?.code,
				rawMessage: e?.raw?.message,
				statusCode: e?.statusCode,
				requestId: e?.requestId
			})

			// Compensating rollback: restore quantities & remove unpaid orders
			await this.rollbackStripeOrders(order_ids, user_id)
			throw new ServiceUnavailableException(
				isProd
					? 'Payment provider error. Please try again later.'
					: `Stripe error: ${stripeMessage}`
			)
		}

		await this.prisma.$transaction(async tx => {
			for (const order of orders) {
				await tx.payment.upsert({
					where: { order_id: order.id },
					create: {
						order_id: order.id,
						provider: PaymentMethod.STRIPE,
						amount: order.total_amount,
						status: PaymentStatus.PENDING,
						provider_payment_id: session.id,
						provider_payload: { session_id: session.id }
					},
					update: {
						provider: PaymentMethod.STRIPE,
						amount: order.total_amount,
						status: PaymentStatus.PENDING,
						provider_payment_id: session.id,
						provider_payload: { session_id: session.id }
					}
				})
			}
		})

		return {
			url: session.url,
			session_id: session.id
		}
	}

	private async rollbackStripeOrders(order_ids: string[], user_id: string) {
		await this.prisma.$transaction(async tx => {
			const ordersWithItems = await tx.order.findMany({
				where: {
					id: { in: order_ids },
					user_id,
					status: OrderStatus.AWAITING_PAYMENT,
					payment_method: PaymentMethod.STRIPE
				},
				select: {
					id: true,
					items: {
						select: { product_id: true, quantity: true }
					}
				}
			})

			for (const order of ordersWithItems) {
				for (const item of order.items) {
					await tx.product.update({
						where: { id: item.product_id },
						data: { quantity: { increment: item.quantity } }
					})
				}
			}

			await tx.payment.deleteMany({
				where: { order_id: { in: ordersWithItems.map(o => o.id) } }
			})
			await tx.order.deleteMany({
				where: { id: { in: ordersWithItems.map(o => o.id) } }
			})
		})
	}

	async handleWebhook(
		signature: string | string[] | undefined,
		payload: Buffer
	) {
		const webhookSecret = this.configService.get<string>(
			Variable.STRIPE_WEBHOOK_SECRET
		)
		if (!webhookSecret) {
			throw new Error('STRIPE_WEBHOOK_SECRET is not set')
		}

		if (!signature || Array.isArray(signature)) {
			throw new BadRequestException('Missing Stripe signature')
		}

		let event: Stripe.Event
		try {
			event = this.stripe.webhooks.constructEvent(
				payload,
				signature,
				webhookSecret
			)
		} catch (e: any) {
			throw new BadRequestException(
				`Webhook signature verification failed: ${e.message}`
			)
		}

		if (event.type === 'checkout.session.completed') {
			const session = event.data.object as Stripe.Checkout.Session
			const rawOrderIds = session.metadata?.order_ids
			const orderIds = (rawOrderIds || '')
				.split(',')
				.map(s => s.trim())
				.filter(Boolean)

			if (orderIds.length) {
				await this.prisma.$transaction(async tx => {
					for (const order_id of orderIds) {
						await tx.payment.updateMany({
							where: { order_id },
							data: {
								status: PaymentStatus.SUCCESS,
								provider_payment_id: session.id,
								provider_payload: session as any
							}
						})
						await tx.order.updateMany({
							where: { id: order_id },
							data: { status: OrderStatus.PAID }
						})
					}
				})
			}
		}

		return { received: true }
	}
}
