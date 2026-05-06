import {
	Controller,
	Get,
	HttpCode,
	NotFoundException,
	Param,
	Query
} from '@nestjs/common'

import { UserService } from '../user.service'

@Controller('sellers')
export class PublicSellerController {
	constructor(private readonly userService: UserService) {}

	@HttpCode(200)
	@Get('public')
	async getAllPublicSellers(@Query('search') search?: string) {
		return this.userService.getAllPublicSellers(search)
	}

	@HttpCode(200)
	@Get(':id/public')
	async getPublicSeller(@Param('id') id: string) {
		const seller = await this.userService.getPublicSellerById(id)
		if (!seller) throw new NotFoundException('Seller not found')
		return seller
	}
}
