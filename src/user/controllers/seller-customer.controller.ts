import {
	Controller,
	Get,
	HttpCode,
	Query,
	ValidationPipe
} from '@nestjs/common'

import { Role } from 'prisma/generated/prisma'

import { Auth } from 'src/auth/decorators/auth.decorator'
import { Roles } from 'src/auth/decorators/roles.decorator'
import { CurrentUser } from 'src/auth/decorators/user.decorator'

import { GetAllSellerCustomerDto } from '../dto/get-all-seller-customer.dto'
import { UserService } from '../user.service'

@Auth()
@Roles(Role.SELLER)
@Controller('seller/customers')
export class SellerCustomerController {
	constructor(private readonly userService: UserService) {}

	@HttpCode(200)
	@Get()
	async getAllSellerCustomers(
		@CurrentUser('id') seller_id: string,
		@Query(new ValidationPipe({ transform: true }))
		paginationDto: GetAllSellerCustomerDto
	) {
		return this.userService.getAllSellerCustomers(seller_id, paginationDto)
	}
}
