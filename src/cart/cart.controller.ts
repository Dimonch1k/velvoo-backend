import {
	Body,
	Controller,
	Delete,
	Get,
	HttpCode,
	Param,
	Patch,
	Post,
	UsePipes,
	ValidationPipe
} from '@nestjs/common'

import { Role } from 'prisma/generated/prisma'

import { Auth } from 'src/auth/decorators/auth.decorator'
import { Roles } from 'src/auth/decorators/roles.decorator'
import { CurrentUser } from 'src/auth/decorators/user.decorator'

import { CartService } from './cart.service'
import { AddToCartDto } from './dto/add-to-cart.dto'
import { UpdateCartItemDto } from './dto/update-cart-item.dto'

@Auth()
@Roles(Role.CUSTOMER)
@Controller('carts')
export class CartController {
	constructor(private readonly cartService: CartService) {}

	@HttpCode(200)
	@Get()
	async getCart(@CurrentUser('id') user_id: string) {
		return await this.cartService.getCart(user_id)
	}

	@UsePipes(new ValidationPipe({ whitelist: true, transform: true }))
	@HttpCode(200)
	@Post('items')
	async addToCart(
		@CurrentUser('id') user_id: string,
		@Body() dto: AddToCartDto
	) {
		return await this.cartService.addToCart(user_id, dto)
	}

	@UsePipes(new ValidationPipe({ whitelist: true, transform: true }))
	@HttpCode(200)
	@Patch('items/:id')
	async updateCartItemQuantity(
		@CurrentUser('id') user_id: string,
		@Param('id') cart_item_id: string,
		@Body() dto: UpdateCartItemDto
	) {
		return await this.cartService.updateCartItem(user_id, cart_item_id, dto)
	}

	@HttpCode(200)
	@Delete('items/:id')
	async removeCartItem(
		@CurrentUser('id') user_id: string,
		@Param('id') cart_item_id: string
	) {
		return await this.cartService.removeCartItem(user_id, cart_item_id)
	}

	@HttpCode(200)
	@Delete()
	async clearCart(@CurrentUser('id') user_id: string) {
		return await this.cartService.clearCart(user_id)
	}
}
