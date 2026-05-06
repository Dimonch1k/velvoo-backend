import {
	Body,
	Controller,
	Get,
	HttpCode,
	Param,
	Patch,
	Post,
	Query,
	UsePipes,
	ValidationPipe
} from '@nestjs/common'

import { Role } from 'prisma/generated/prisma'

import { Auth } from 'src/auth/decorators/auth.decorator'
import { Roles } from 'src/auth/decorators/roles.decorator'
import { CurrentUser } from 'src/auth/decorators/user.decorator'
import { PaginationDto } from 'src/pagination/pagination.dto'

import { CreateOrderDto } from './dto/create-order.dto'
import { GetAllOrderDto } from './dto/get-all-order.dto'
import { UpdateOrderStatusDto } from './dto/update-order-status.dto'
import { OrderService } from './order.service'

@Auth()
@Controller('orders')
export class OrderController {
	constructor(private readonly orderService: OrderService) {}

	// Customer routes
	@Roles(Role.CUSTOMER)
	@UsePipes(new ValidationPipe({ whitelist: true, transform: true }))
	@HttpCode(200)
	@Post()
	async create(
		@CurrentUser('id') user_id: string,
		@Body() dto: CreateOrderDto
	) {
		return await this.orderService.create(dto, user_id)
	}

	@Roles(Role.CUSTOMER)
	@UsePipes(new ValidationPipe({ whitelist: true, transform: true }))
	@HttpCode(200)
	@Get('my')
	async getUserOrders(
		@CurrentUser('id') user_id: string,
		@Query(new ValidationPipe({ transform: true }))
		paginationDto: GetAllOrderDto
	) {
		return await this.orderService.getUserOrders(user_id, paginationDto)
	}

	@Roles(Role.CUSTOMER)
	@HttpCode(200)
	@Get('my/:id')
	async getUserOrder(
		@CurrentUser('id') user_id: string,
		@Param('id') orderId: string
	) {
		return await this.orderService.getUserOrder(orderId, user_id)
	}

	@Roles(Role.CUSTOMER)
	@HttpCode(200)
	@Post('my/:id/cancel')
	async cancelMyOrder(
		@CurrentUser('id') user_id: string,
		@Param('id') orderId: string
	) {
		return await this.orderService.cancelOrder(orderId, user_id)
	}

	// Seller routes
	@Roles(Role.SELLER)
	@UsePipes(new ValidationPipe({ whitelist: true, transform: true }))
	@HttpCode(200)
	@Get('seller')
	async getSellerOrders(
		@CurrentUser('id') seller_id: string,
		@Query() paginationDto: PaginationDto
	) {
		return await this.orderService.getSellerOrders(seller_id, paginationDto)
	}

	@Roles(Role.SELLER)
	@HttpCode(200)
	@Get('seller/:id')
	async getSellerOrder(
		@CurrentUser('id') seller_id: string,
		@Param('id') orderId: string
	) {
		return await this.orderService.getSellerOrder(orderId, seller_id)
	}

	@Roles(Role.SELLER)
	@UsePipes(new ValidationPipe({ whitelist: true, transform: true }))
	@HttpCode(200)
	@Patch('seller/:id/status')
	async updateOrderStatusAsSeller(
		@CurrentUser('id') seller_id: string,
		@Param('id') orderId: string,
		@Body() dto: UpdateOrderStatusDto
	) {
		return await this.orderService.updateStatusBySeller(orderId, seller_id, dto)
	}

	@Roles(Role.SELLER)
	@HttpCode(200)
	@Post('seller/:id/cancel')
	async cancelOrderAsSeller(
		@CurrentUser('id') seller_id: string,
		@Param('id') orderId: string
	) {
		return await this.orderService.cancelOrderBySeller(orderId, seller_id)
	}

	// Admin routes
	@Roles(Role.ADMIN)
	@UsePipes(new ValidationPipe({ whitelist: true, transform: true }))
	@HttpCode(200)
	@Get()
	async getAllOrders(@Query() paginationDto: PaginationDto) {
		return await this.orderService.getAll(paginationDto)
	}

	@Roles(Role.ADMIN)
	@HttpCode(200)
	@Get(':id')
	async getOrderById(@Param('id') orderId: string) {
		return await this.orderService.getById(orderId)
	}

	@Roles(Role.ADMIN)
	@UsePipes(new ValidationPipe({ whitelist: true, transform: true }))
	@HttpCode(200)
	@Patch(':id/status')
	async updateOrderStatus(
		@Param('id') orderId: string,
		@Body() dto: UpdateOrderStatusDto
	) {
		return await this.orderService.updateStatus(orderId, dto)
	}

	@Roles(Role.ADMIN)
	@HttpCode(200)
	@Post(':id/cancel')
	async cancelOrder(@Param('id') orderId: string) {
		return await this.orderService.cancelOrder(orderId)
	}
}
