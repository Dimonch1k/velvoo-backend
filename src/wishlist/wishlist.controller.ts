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

import { AddWishlistItemDto } from './dto/add-wishlist-item.dto'
import { CreateWishlistDto } from './dto/create-wishlist.dto'
import { MoveWishlistItemDto } from './dto/move-wishlist-item.dto'
import { UpdateWishlistDto } from './dto/update-wishlist.dto'
import { WishlistService } from './wishlist.service'

@Auth()
@Roles(Role.CUSTOMER)
@Controller('wishlists')
export class WishlistController {
	constructor(private readonly wishlistService: WishlistService) {}

	@HttpCode(200)
	@Get()
	async getWishlists(@CurrentUser('id') user_id: string) {
		return await this.wishlistService.getWishlists(user_id)
	}

	@HttpCode(200)
	@Get(':id')
	async getWishlistById(
		@CurrentUser('id') user_id: string,
		@Param('id') wishlist_id: string
	) {
		return await this.wishlistService.getWishlistById(user_id, wishlist_id)
	}

	@UsePipes(new ValidationPipe({ whitelist: true, transform: true }))
	@HttpCode(200)
	@Post()
	async createWishlist(
		@CurrentUser('id') user_id: string,
		@Body() dto: CreateWishlistDto
	) {
		return await this.wishlistService.createWishlist(user_id, dto.name)
	}

	@UsePipes(new ValidationPipe({ whitelist: true, transform: true }))
	@HttpCode(200)
	@Patch(':id')
	async updateWishlist(
		@CurrentUser('id') user_id: string,
		@Param('id') wishlist_id: string,
		@Body() dto: UpdateWishlistDto
	) {
		return await this.wishlistService.updateWishlist(
			user_id,
			wishlist_id,
			dto.name
		)
	}

	@HttpCode(200)
	@Delete(':id')
	async deleteWishlist(
		@CurrentUser('id') user_id: string,
		@Param('id') wishlist_id: string
	) {
		return await this.wishlistService.deleteWishlist(user_id, wishlist_id)
	}

	@UsePipes(new ValidationPipe({ whitelist: true, transform: true }))
	@HttpCode(200)
	@Post(':id/items')
	async addProductToWishlist(
		@CurrentUser('id') user_id: string,
		@Param('id') wishlist_id: string,
		@Body() dto: AddWishlistItemDto
	) {
		return await this.wishlistService.addProductToWishlist(
			user_id,
			wishlist_id,
			dto.product_id
		)
	}

	@HttpCode(200)
	@Delete(':id/items/:productId')
	async removeProductFromWishlist(
		@CurrentUser('id') user_id: string,
		@Param('id') wishlist_id: string,
		@Param('productId') product_id: string
	) {
		return await this.wishlistService.removeProductFromWishlist(
			user_id,
			wishlist_id,
			product_id
		)
	}

	@UsePipes(new ValidationPipe({ whitelist: true, transform: true }))
	@HttpCode(200)
	@Post('items/:productId/move')
	async moveProductToWishlist(
		@CurrentUser('id') user_id: string,
		@Param('productId') product_id: string,
		@Body() dto: MoveWishlistItemDto
	) {
		return await this.wishlistService.moveProductToWishlist(
			user_id,
			product_id,
			dto.to_wishlist_id
		)
	}

	@HttpCode(200)
	@Post('default/toggle/:productId')
	async toggleDefault(
		@CurrentUser('id') user_id: string,
		@Param('productId') product_id: string
	) {
		return await this.wishlistService.toggleDefault(user_id, product_id)
	}
}
