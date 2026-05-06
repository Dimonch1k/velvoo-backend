import { Module } from '@nestjs/common'
import { ConfigModule } from '@nestjs/config'

import { CategoryModule } from 'src/category/category.module'
import { PaginationModule } from 'src/pagination/pagination.module'
import { PrismaService } from 'src/prisma.service'

import { ProductController } from './product.controller'
import { ProductService } from './product.service'

@Module({
	imports: [CategoryModule, PaginationModule, ConfigModule],
	controllers: [ProductController],
	providers: [ProductService, PrismaService],
	exports: [ProductService]
})
export class ProductModule {}
