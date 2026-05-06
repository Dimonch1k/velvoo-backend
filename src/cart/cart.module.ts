import { Module } from '@nestjs/common'
import { ConfigModule } from '@nestjs/config'

import { PrismaService } from 'src/prisma.service'

import { CartController } from './cart.controller'
import { CartService } from './cart.service'

@Module({
	imports: [ConfigModule],
	controllers: [CartController],
	providers: [CartService, PrismaService],
	exports: [CartService]
})
export class CartModule {}
