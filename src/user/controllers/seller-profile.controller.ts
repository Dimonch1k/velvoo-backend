import {
	Body,
	Controller,
	Get,
	HttpCode,
	Put,
	UsePipes,
	ValidationPipe
} from '@nestjs/common'

import { Role } from 'prisma/generated/prisma'

import { Auth } from 'src/auth/decorators/auth.decorator'
import { Roles } from 'src/auth/decorators/roles.decorator'
import { CurrentUser } from 'src/auth/decorators/user.decorator'

import { UpdateSellerProfileDto } from '../dto/update-seller-profile.dto'
import { UserService } from '../user.service'

@Auth()
@Roles(Role.SELLER)
@Controller('seller/profile')
export class SellerProfileController {
	constructor(private readonly userService: UserService) {}

	@HttpCode(200)
	@Get()
	getSellerProfile(@CurrentUser('id') user_id: string) {
		return this.userService.getSellerProfile(user_id)
	}

	@HttpCode(200)
	@Put()
	@UsePipes(new ValidationPipe({ whitelist: true, transform: true }))
	updateSellerProfile(
		@CurrentUser('id') user_id: string,
		@Body() dto: UpdateSellerProfileDto
	) {
		return this.userService.updateSellerProfile(user_id, dto)
	}
}
