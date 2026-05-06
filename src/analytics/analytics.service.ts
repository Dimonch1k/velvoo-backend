import { Injectable } from '@nestjs/common'

import { OrderStatus, Role } from 'prisma/generated/prisma'

import { PrismaService } from 'src/prisma.service'

import { AnalyticsInterval, DateRangeDto } from './dto/date-range.dto'

const DEFAULT_RANGE_DAYS = 30

function getDefaultRange() {
	const end = new Date()
	const start = new Date(end)
	start.setDate(start.getDate() - DEFAULT_RANGE_DAYS)
	return { start, end }
}

function toISOStringDate(d: Date) {
	return d.toISOString()
}

@Injectable()
export class AnalyticsService {
	constructor(private readonly prisma: PrismaService) {}

	private normalizeDateRange(dto: DateRangeDto) {
		const { start, end } = getDefaultRange()

		const startDate = dto.start_date ? new Date(dto.start_date) : start
		const endDate = dto.end_date ? new Date(dto.end_date) : end
		const interval = dto.interval ?? AnalyticsInterval.DAY

		return { startDate, endDate, interval }
	}

	async getSellerDashboard(seller_id: string, dto: DateRangeDto) {
		const { startDate, endDate, interval } = this.normalizeDateRange(dto)

		// Get seller's orders with items
		const orders = await this.prisma.order.findMany({
			where: {
				created_at: { gte: startDate, lte: endDate },
				items: {
					some: {
						product: { seller_id }
					}
				}
			},
			include: {
				items: {
					include: {
						product: {
							select: {
								seller_id: true
							}
						}
					}
				}
			}
		})

		// Get orders by status for this seller
		const ordersByStatus = await this.prisma.order.groupBy({
			by: ['status'],
			where: {
				created_at: { gte: startDate, lte: endDate },
				items: { some: { product: { seller_id } } }
			},
			_count: { _all: true }
		})

		// Get seller's products with their order items and comments
		const products = await this.prisma.product.findMany({
			where: { seller_id },
			include: {
				order_items: {
					include: {
						order: true
					}
				},
				comments: true
			}
		})

		// Get low stock products
		const lowStock = await this.prisma.product.findMany({
			where: { seller_id, quantity: { lte: 5 } },
			orderBy: { quantity: 'asc' },
			select: { id: true, title: true, quantity: true },
			take: 8
		})

		// Calculate KPIs
		const paidOrders = orders.filter(
			order =>
				order.status === OrderStatus.PAID ||
				order.status === OrderStatus.SHIPPED ||
				order.status === OrderStatus.COMPLETED
		)
		const revenue = paidOrders.reduce((total, order) => {
			const sellerItems = order.items.filter(
				item => item.product.seller_id === seller_id
			)
			return (
				total +
				sellerItems.reduce(
					(orderTotal, item) => orderTotal + item.price * item.quantity,
					0
				)
			)
		}, 0)

		const ordersCount = paidOrders.length
		const uniqueCustomers = new Set(paidOrders.map(order => order.user_id)).size

		// Calculate repeat customers
		const customerOrderCounts = paidOrders.reduce(
			(acc, order) => {
				acc[order.user_id] = (acc[order.user_id] || 0) + 1
				return acc
			},
			{} as Record<string, number>
		)
		const repeatCustomers = Object.values(customerOrderCounts).filter(
			count => count > 1
		).length

		const avgOrderValue =
			ordersCount > 0 ? Math.round(revenue / ordersCount) : 0

		// Process products for top products analytics
		const topProducts = products
			.map(product => {
				const validOrderItems = product.order_items.filter(
					item =>
						(item.order.status === OrderStatus.PAID ||
							item.order.status === OrderStatus.SHIPPED ||
							item.order.status === OrderStatus.COMPLETED) &&
						item.order.created_at >= startDate &&
						item.order.created_at <= endDate
				)

				const productRevenue = validOrderItems.reduce((total, item) => {
					return total + item.price * item.quantity
				}, 0)
				const quantitySold = validOrderItems.reduce(
					(total, item) => total + item.quantity,
					0
				)

				return {
					product_id: product.id,
					title: product.title,
					revenue: productRevenue,
					quantity_sold: quantitySold,
					rating: product.rating,
					comments_count: product.comments.length
				}
			})
			.filter(product => product.revenue > 0)
			.sort((a, b) => b.revenue - a.revenue)
			.slice(0, 8)

		// Generate revenue series
		const revenueSeries = this.generateRevenueSeries(
			paidOrders,
			seller_id,
			interval,
			startDate,
			endDate
		)

		const ordersByStatusMap = ordersByStatus.reduce<Record<string, number>>(
			(acc, row) => {
				acc[row.status] = row._count._all
				return acc
			},
			{}
		)

		return {
			range: {
				start_date: toISOStringDate(startDate),
				end_date: toISOStringDate(endDate),
				interval
			},
			kpis: {
				revenue,
				orders_count: ordersCount,
				avg_order_value: avgOrderValue,
				unique_customers: uniqueCustomers,
				repeat_customers: repeatCustomers
			},
			orders_by_status: ordersByStatusMap,
			revenue_series: revenueSeries,
			top_products: topProducts,
			low_stock: lowStock
		}
	}

	async getAdminDashboard(dto: DateRangeDto) {
		const { startDate, endDate, interval } = this.normalizeDateRange(dto)
		const paidStatuses = [
			OrderStatus.PAID,
			OrderStatus.SHIPPED,
			OrderStatus.COMPLETED
		]

		// Get basic counts
		const [
			userCounts,
			productsCount,
			ordersCount,
			ordersByStatus,
			paymentsByStatus
		] = await Promise.all([
			this.prisma.user.groupBy({
				by: ['role'],
				where: { is_deleted: false },
				_count: { _all: true }
			}),
			this.prisma.product.count(),
			this.prisma.order.count({
				where: { created_at: { gte: startDate, lte: endDate } }
			}),
			this.prisma.order.groupBy({
				by: ['status'],
				where: { created_at: { gte: startDate, lte: endDate } },
				_count: { _all: true }
			}),
			this.prisma.payment.groupBy({
				by: ['status'],
				where: { created_at: { gte: startDate, lte: endDate } },
				_count: { _all: true },
				_sum: { amount: true }
			})
		])

		// Get paid orders for revenue calculations
		const paidOrders = await this.prisma.order.findMany({
			where: {
				status: { in: paidStatuses },
				created_at: { gte: startDate, lte: endDate }
			},
			include: {
				items: {
					include: {
						product: {
							include: {
								seller: true
							}
						}
					}
				}
			}
		})

		// Get sellers with their products and order items
		const sellers = await this.prisma.user.findMany({
			where: {
				role: Role.SELLER,
				is_deleted: false
			},
			include: {
				products: {
					include: {
						order_items: {
							include: {
								order: true
							}
						}
					}
				}
			}
		})

		// Calculate total revenue
		const revenue = paidOrders.reduce((total, order) => {
			return (
				total +
				order.items.reduce(
					(orderTotal, item) => orderTotal + item.price * item.quantity,
					0
				)
			)
		}, 0)

		// Generate revenue series
		const revenueSeries = this.generateRevenueSeries(
			paidOrders,
			null,
			interval,
			startDate,
			endDate
		)

		// Calculate top sellers
		const topSellers = sellers
			.map(seller => {
				let sellerRevenue = 0
				let sellerOrders = 0

				seller.products.forEach(product => {
					product.order_items.forEach(item => {
						if (
							(item.order.status === OrderStatus.PAID ||
								item.order.status === OrderStatus.SHIPPED ||
								item.order.status === OrderStatus.COMPLETED) &&
							item.order.created_at >= startDate &&
							item.order.created_at <= endDate
						) {
							sellerRevenue += item.price * item.quantity
							sellerOrders += 1
						}
					})
				})

				return {
					seller_id: seller.id,
					first_name: seller.first_name,
					last_name: seller.last_name,
					revenue: sellerRevenue,
					orders: sellerOrders
				}
			})
			.filter(seller => seller.revenue > 0)
			.sort((a, b) => b.revenue - a.revenue)
			.slice(0, 8)

		const usersByRole = userCounts.reduce<Record<string, number>>(
			(acc, row) => {
				acc[row.role] = row._count._all
				return acc
			},
			{}
		)

		const ordersByStatusMap = ordersByStatus.reduce<Record<string, number>>(
			(acc, row) => {
				acc[row.status] = row._count._all
				return acc
			},
			{}
		)

		const paymentsByStatusMap = paymentsByStatus.reduce<
			Record<string, { count: number; amount: number }>
		>((acc, row) => {
			acc[row.status] = { count: row._count._all, amount: row._sum.amount ?? 0 }
			return acc
		}, {})

		return {
			range: {
				start_date: toISOStringDate(startDate),
				end_date: toISOStringDate(endDate),
				interval
			},
			kpis: {
				revenue,
				orders_count: ordersCount,
				users_count: Object.values(usersByRole).reduce((a, b) => a + b, 0),
				sellers_count: usersByRole.SELLER ?? 0,
				customers_count: usersByRole.CUSTOMER ?? 0,
				products_count: productsCount
			},
			users_by_role: usersByRole,
			orders_by_status: ordersByStatusMap,
			payments_by_status: paymentsByStatusMap,
			revenue_series: revenueSeries,
			top_sellers: topSellers
		}
	}

	private generateRevenueSeries(
		orders: any[],
		seller_id: string | null,
		interval: AnalyticsInterval,
		startDate: Date,
		endDate: Date
	) {
		// Group orders by date interval
		const groupedData = orders.reduce(
			(acc, order) => {
				let orderItems = order.items
				if (seller_id) {
					orderItems = order.items.filter(
						(item: any) => item.product.seller_id === seller_id
					)
				}

				const orderRevenue = orderItems.reduce(
					(total: number, item: any) => total + item.price * item.quantity,
					0
				)

				if (orderRevenue === 0) return acc

				const orderDate = new Date(order.created_at)
				let key: string

				switch (interval) {
					case AnalyticsInterval.DAY:
						key = orderDate.toISOString().split('T')[0]
						break
					case AnalyticsInterval.WEEK:
						// Use Monday as start of week (ISO week)
						const monday = new Date(orderDate)
						const day = orderDate.getDay()
						const diff = orderDate.getDate() - day + (day === 0 ? -6 : 1) // Adjust for Sunday
						monday.setDate(diff)
						key = monday.toISOString().split('T')[0]
						break
					case AnalyticsInterval.MONTH:
						// Use first day of month as key
						key = `${orderDate.getFullYear()}-${String(orderDate.getMonth() + 1).padStart(2, '0')}-01`
						break
					default:
						key = orderDate.toISOString().split('T')[0]
				}

				if (!acc[key]) {
					acc[key] = { revenue: 0, orders: 0 }
				}

				acc[key].revenue += orderRevenue
				acc[key].orders += 1

				return acc
			},
			{} as Record<string, { revenue: number; orders: number }>
		)

		// Fill missing dates in the range with zero values
		const filledData = this.fillMissingDates(
			groupedData,
			interval,
			startDate,
			endDate
		)

		// Convert to array and sort by date
		return Object.entries(filledData)
			.map(([date, data]: [string, { revenue: number; orders: number }]) => ({
				date: new Date(date).toISOString(),
				revenue: data.revenue,
				orders: data.orders
			}))
			.sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime())
	}

	private fillMissingDates(
		groupedData: Record<string, { revenue: number; orders: number }>,
		interval: AnalyticsInterval,
		startDate: Date,
		endDate: Date
	): Record<string, { revenue: number; orders: number }> {
		const result = { ...groupedData }

		const currentDate = new Date(startDate)

		while (currentDate <= endDate) {
			let key: string

			switch (interval) {
				case AnalyticsInterval.DAY:
					key = currentDate.toISOString().split('T')[0]
					currentDate.setDate(currentDate.getDate() + 1)
					break
				case AnalyticsInterval.WEEK:
					// Get Monday of current week
					const monday = new Date(currentDate)
					const day = currentDate.getDay()
					const diff = currentDate.getDate() - day + (day === 0 ? -6 : 1)
					monday.setDate(diff)
					key = monday.toISOString().split('T')[0]
					// Jump to next Monday
					currentDate.setDate(currentDate.getDate() + 7)
					break
				case AnalyticsInterval.MONTH:
					key = `${currentDate.getFullYear()}-${String(currentDate.getMonth() + 1).padStart(2, '0')}-01`
					// Jump to next month
					currentDate.setMonth(currentDate.getMonth() + 1)
					break
				default:
					key = currentDate.toISOString().split('T')[0]
					currentDate.setDate(currentDate.getDate() + 1)
			}

			if (!result[key]) {
				result[key] = { revenue: 0, orders: 0 }
			}
		}

		return result
	}
}
