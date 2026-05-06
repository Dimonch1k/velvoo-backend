import { Module } from '@nestjs/common'
import { ConfigModule } from '@nestjs/config'

import { PrismaService } from 'src/prisma.service'

import { WishlistController } from './wishlist.controller'
import { WishlistService } from './wishlist.service'

@Module({
	imports: [ConfigModule],
	controllers: [WishlistController],
	providers: [WishlistService, PrismaService],
	exports: [WishlistService]
})
export class WishlistModule {}
