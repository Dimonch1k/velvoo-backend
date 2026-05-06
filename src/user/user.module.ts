import { Module } from '@nestjs/common'

import { PaginationModule } from 'src/pagination/pagination.module'
import { PrismaService } from 'src/prisma.service'

import { AdminUserController } from './controllers/admin-user.controller'
import { PublicSellerController } from './controllers/public-seller.controller'
import { SellerCustomerController } from './controllers/seller-customer.controller'
import { SellerProfileController } from './controllers/seller-profile.controller'
import { UserController } from './controllers/user.controller'
import { UserService } from './user.service'

@Module({
	imports: [PaginationModule],
	controllers: [
		UserController,
		AdminUserController,
		PublicSellerController,
		SellerCustomerController,
		SellerProfileController
	],
	providers: [UserService, PrismaService],
	exports: [UserService]
})
export class UserModule {}
