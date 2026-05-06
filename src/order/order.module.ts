import { forwardRef, Module } from '@nestjs/common'
import { ConfigModule } from '@nestjs/config'

import { PaginationModule } from 'src/pagination/pagination.module'
import { PrismaService } from 'src/prisma.service'
import { ProductModule } from 'src/product/product.module'

import { OrderController } from './order.controller'
import { OrderService } from './order.service'

@Module({
	imports: [forwardRef(() => ProductModule), ConfigModule, PaginationModule],
	controllers: [OrderController],
	providers: [OrderService, PrismaService],
	exports: [OrderService]
})
export class OrderModule {}
