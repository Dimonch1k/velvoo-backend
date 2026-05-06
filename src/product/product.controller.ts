import * as fs from 'fs'
import * as path from 'path'
import {
	BadRequestException,
	Body,
	Controller,
	Delete,
	Get,
	HttpCode,
	Param,
	Post,
	Put,
	Query,
	UseGuards,
	UsePipes,
	ValidationPipe
} from '@nestjs/common'
import { ConfigService } from '@nestjs/config'

import { Role } from 'prisma/generated/prisma'

import { Auth } from 'src/auth/decorators/auth.decorator'
import { Roles } from 'src/auth/decorators/roles.decorator'
import { CurrentUser } from 'src/auth/decorators/user.decorator'
import { OptionalJwtAuthGuard } from 'src/auth/guards/optional-jwt.guard'

import { CreateProductWithImagesDto } from './dto/create-product-with-images.dto'
import { CreateProductDto } from './dto/create-product.dto'
import { GetAllProductDto } from './dto/get-all-product.dto'
import { ProductImagesDto } from './dto/product-images.dto'
import { ReorderProductImagesDto } from './dto/reorder-product-images.dto'
import { UpdateProductDto } from './dto/update-product.dto'
import { ProductService } from './product.service'

@Controller('products')
export class ProductController {
	constructor(
		private readonly productService: ProductService,
		private readonly configService: ConfigService
	) {}

	// Get all
	@UseGuards(OptionalJwtAuthGuard)
	@HttpCode(200)
	@Get()
	async getAll(
		@CurrentUser('id') user_id: string | null,
		@Query(new ValidationPipe({ transform: true }))
		paginationDto: GetAllProductDto
	) {
		return this.productService.getAll(paginationDto, user_id)
	}

	@HttpCode(200)
	@Get('filters/meta')
	async getFiltersMeta(
		@Query(new ValidationPipe({ transform: true }))
		paginationDto: GetAllProductDto
	) {
		return this.productService.getFiltersMeta(paginationDto)
	}

	@HttpCode(200)
	@Get('categories/meta')
	async getCategoriesMeta(
		@Query(new ValidationPipe({ transform: true }))
		paginationDto: GetAllProductDto
	) {
		return this.productService.getCategoriesMeta(paginationDto)
	}

	// Seller routes
	@Auth()
	@Roles(Role.SELLER)
	@HttpCode(200)
	@Get('seller/get-all')
	async getSellerProducts(
		@CurrentUser('id') seller_id: string,
		@Query(new ValidationPipe({ transform: true }))
		paginationDto: GetAllProductDto
	) {
		return this.productService.getSellerProducts(seller_id, paginationDto)
	}

	// Get by ID
	@UseGuards(OptionalJwtAuthGuard)
	@HttpCode(200)
	@Get(':id')
	async getById(
		@Param('id') id: string,
		@CurrentUser('id') user_id: string | null
	) {
		return this.productService.getById(id, user_id)
	}

	// Get by slug
	@UseGuards(OptionalJwtAuthGuard)
	@HttpCode(200)
	@Get('slug/:slug')
	async getBySlug(
		@Param('slug') slug: string,
		@CurrentUser('id') user_id: string | null
	) {
		return this.productService.getBySlug(slug, user_id)
	}

	// Create
	@Auth()
	@Roles(Role.SELLER, Role.ADMIN)
	@UsePipes(new ValidationPipe({ whitelist: true, transform: true }))
	@HttpCode(200)
	@Post()
	async create(
		@CurrentUser('id') seller_id: string,
		@Body() dto: CreateProductWithImagesDto
	) {
		try {
			if (!dto.image_urls?.length) {
				throw new BadRequestException('At least one image is required')
			}
			const { image_urls, ...productDto } = dto
			return await this.productService.create(
				productDto as CreateProductDto,
				seller_id,
				image_urls
			)
		} catch (error) {
			throw error
		}
	}

	// Duplicate
	@Auth()
	@Roles(Role.SELLER)
	@HttpCode(200)
	@Post(':id/duplicate')
	async duplicate(
		@CurrentUser('id') seller_id: string,
		@Param('id') id: string
	) {
		return this.productService.duplicateProduct(id, seller_id)
	}

	// Add images
	@Auth()
	@Roles(Role.SELLER, Role.ADMIN)
	@UsePipes(new ValidationPipe({ whitelist: true, transform: true }))
	@HttpCode(200)
	@Post(':id/images')
	async addImages(
		@CurrentUser('id') user_id: string,
		@Param('id') product_id: string,
		@Body() dto: ProductImagesDto
	) {
		if (!dto.image_urls?.length) {
			throw new BadRequestException('At least one image is required')
		}
		return this.productService.addImages(product_id, user_id, dto.image_urls)
	}

	// Delete image
	@Auth()
	@Roles(Role.SELLER, Role.ADMIN)
	@HttpCode(200)
	@Delete('images/:imageId')
	async deleteImage(
		@CurrentUser('id') user_id: string,
		@Param('imageId') image_id: string
	) {
		return this.productService.deleteImage(image_id, user_id)
	}

	// Reorder images
	@Auth()
	@Roles(Role.SELLER, Role.ADMIN)
	@UsePipes(new ValidationPipe({ whitelist: true, transform: true }))
	@HttpCode(200)
	@Put(':id/images/reorder')
	async reorderImages(
		@CurrentUser('id') user_id: string,
		@Param('id') product_id: string,
		@Body() dto: ReorderProductImagesDto
	) {
		return this.productService.reorderImages(product_id, user_id, dto.image_ids)
	}

	// Update
	@Auth()
	@Roles(Role.SELLER, Role.ADMIN)
	@UsePipes(new ValidationPipe({ whitelist: true, transform: true }))
	@HttpCode(200)
	@Put(':id')
	async update(
		@CurrentUser('id') seller_id: string,
		@Param('id') id: string,
		@Body() dto: UpdateProductDto
	) {
		return this.productService.update(id, dto, seller_id)
	}

	// Delete
	@Auth()
	@Roles(Role.SELLER)
	@HttpCode(200)
	@Delete(':id')
	async delete(@CurrentUser('id') seller_id: string, @Param('id') id: string) {
		const product = await this.productService.getByIdRaw(id)

		await this.productService.delete(id, seller_id)
		if (Array.isArray((product as any).images)) {
			;(product as any).images.forEach((img: any) => {
				const imagePath = path.join(process.cwd(), img.url)
				if (fs.existsSync(imagePath)) {
					fs.unlinkSync(imagePath)
				}
			})
		}
	}

	// Admin routes
	@Auth()
	@Roles(Role.ADMIN)
	@HttpCode(200)
	@Delete('admin/:id')
	async adminDelete(@Param('id') id: string) {
		const product = await this.productService.getByIdRaw(id)

		await this.productService.adminDelete(id)
		if (Array.isArray((product as any).images)) {
			;(product as any).images.forEach((img: any) => {
				const imagePath = path.join(process.cwd(), img.url)
				if (fs.existsSync(imagePath)) {
					fs.unlinkSync(imagePath)
				}
			})
		}
	}
}
