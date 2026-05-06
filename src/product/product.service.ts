import * as fs from 'fs'
import * as path from 'path'
import {
	BadRequestException,
	Injectable,
	Logger,
	NotFoundException
} from '@nestjs/common'
import { ConfigService } from '@nestjs/config'

import { Prisma, Role } from 'prisma/generated/prisma'

import { CategoryService } from 'src/category/category.service'
import { PaginationService } from 'src/pagination/pagination.service'
import { PrismaService } from 'src/prisma.service'
import { S3Service } from 'src/s3/s3.service'
import { slugify } from 'src/utils/slug.util'

import { Variable } from '../auth/enums/env.enum'
import { CreateProductDto } from './dto/create-product.dto'
import { EnumProductSort, GetAllProductDto } from './dto/get-all-product.dto'
import { UpdateProductDto } from './dto/update-product.dto'
import { returnProductObject } from './return-product.object'

@Injectable()
export class ProductService {
	private readonly logger = new Logger(ProductService.name)

	constructor(
		private readonly prisma: PrismaService,
		private readonly categoryService: CategoryService,
		private readonly paginationService: PaginationService,
		private readonly configService: ConfigService,
		private readonly s3Service: S3Service
	) {}

	async create(dto: CreateProductDto, seller_id: string, image_urls: string[]) {
		const category_id = dto.category_id
			? await this.categoryService.resolveCategoryIdOrThrow(dto.category_id)
			: undefined

		if (!image_urls?.length) {
			throw new BadRequestException('At least one image is required')
		}

		// Custom validation for discounted price
		const discounted_price = (dto as any)?.discounted_price
		const price = (dto as any)?.price
		if (discounted_price !== undefined && discounted_price !== null) {
			if (typeof discounted_price !== 'number' || typeof price !== 'number') {
				throw new BadRequestException('Invalid price values')
			}
			if (discounted_price <= price) {
				throw new BadRequestException(
					'Discounted price must be higher than regular price'
				)
			}
		}

		const { specifications, ...dtoData } = dto
		const slug = slugify(dtoData.title)

		const existingProduct = await this.prisma.product.findUnique({
			where: { slug }
		})

		if (existingProduct) {
			throw new BadRequestException('Product with this title already exists')
		}

		const createdProduct = await this.prisma.product.create({
			data: {
				...dtoData,
				...(category_id ? { category_id } : {}),
				slug,
				seller_id,
				images: {
					create: image_urls.map((url, index) => ({
						url,
						order: index
					}))
				},
				specifications: specifications?.length
					? {
							create: specifications
								.filter(s => s.key && s.value)
								.map((s, index) => ({
									key: s.key,
									value: s.value,
									order: index
								}))
						}
					: undefined
			}
		})

		if (!createdProduct) {
			throw new BadRequestException('Failed to create product')
		}

		// Organize images into product-specific folders
		try {
			const organizedUrls = await this.s3Service.organizeProductImages(
				image_urls,
				createdProduct.id
			)

			// Update database with organized URLs
			await this.prisma.productImage.updateMany({
				where: { product_id: createdProduct.id, order: 0 },
				data: {
					url: organizedUrls[0] // Update first image
				}
			})

			// Update remaining images
			for (let i = 1; i < organizedUrls.length; i++) {
				await this.prisma.productImage.updateMany({
					where: {
						product_id: createdProduct.id,
						order: i
					},
					data: {
						url: organizedUrls[i]
					}
				})
			}
		} catch (error) {
			this.logger.error(`Failed to organize product images: ${error.message}`)
			// Continue without failing the request - images are still accessible
		}

		return createdProduct
	}

	async addImages(product_id: string, user_id: string, image_urls: string[]) {
		if (!image_urls?.length) {
			throw new BadRequestException('At least one image is required')
		}

		const product = await this.assertCanEditProduct(product_id, user_id)

		const existingCount = await (this.prisma as any).productImage.count({
			where: { product_id: product.id }
		})

		// Organize images into product-specific folders before saving
		let organizedUrls = image_urls
		try {
			organizedUrls = await this.s3Service.organizeProductImages(
				image_urls,
				product_id
			)
		} catch (error) {
			this.logger.error(`Failed to organize product images: ${error.message}`)
			// Continue with original URLs if organization fails
		}

		await (this.prisma as any).productImage.createMany({
			data: organizedUrls.map((url, index) => ({
				product_id: product.id,
				url,
				order: existingCount + index
			}))
		})

		return this.getById(product.id)
	}

	async deleteImage(image_id: string, user_id: string) {
		const image = await (this.prisma as any).productImage.findUnique({
			where: { id: image_id },
			select: { id: true, url: true, order: true, product_id: true }
		})

		if (!image) {
			throw new NotFoundException('Image not found')
		}

		await this.assertCanEditProduct(image.product_id, user_id)

		const imagesCount = await (this.prisma as any).productImage.count({
			where: { product_id: image.product_id }
		})

		if (imagesCount <= 1) {
			throw new BadRequestException('Cannot delete the last product image')
		}

		await this.prisma.$transaction(async tx => {
			await (tx as any).productImage.delete({ where: { id: image.id } })

			const remaining = await (tx as any).productImage.findMany({
				where: { product_id: image.product_id },
				orderBy: { order: 'asc' },
				select: { id: true, url: true }
			})

			await Promise.all(
				remaining.map((img, index) =>
					(tx as any).productImage.update({
						where: { id: img.id },
						data: { order: index }
					})
				)
			)
		})

		// Delete file from S3 if it's an S3 URL, otherwise try local deletion
		if (image.url.startsWith('https://')) {
			// Extract key from S3 URL
			const urlParts = image.url.split('/')
			const key = urlParts.slice(3).join('/') // Remove https://bucket.s3.region.amazonaws.com/
			await this.s3Service.deleteFile(key)
		} else {
			// Local file deletion (fallback)
			const imagePath = path.join(process.cwd(), image.url)
			if (fs.existsSync(imagePath)) {
				fs.unlinkSync(imagePath)
			}
		}

		return { id: image.id, url: image.url }
	}

	async reorderImages(
		product_id: string,
		user_id: string,
		image_ids: string[]
	) {
		if (!image_ids?.length) {
			throw new BadRequestException('image_ids is required')
		}

		await this.assertCanEditProduct(product_id, user_id)

		const existing = await this.prisma.productImage.findMany({
			where: { product_id },
			orderBy: { order: 'asc' },
			select: { id: true, url: true }
		})

		if (existing.length !== image_ids.length) {
			throw new BadRequestException('image_ids length mismatch')
		}

		const existingSet = new Set(existing.map(i => i.id))
		for (const id of image_ids) {
			if (!existingSet.has(id)) {
				throw new BadRequestException('Invalid image id')
			}
		}

		await this.prisma.$transaction(async tx => {
			// Delete all images for this product
			await tx.productImage.deleteMany({
				where: { product_id }
			})
			// Recreate images with new order
			await tx.productImage.createMany({
				data: image_ids.map((id, index) => {
					const img = existing.find(i => i.id === id)
					if (!img) throw new BadRequestException('Invalid image id')
					return {
						id: img.id,
						product_id,
						url: img.url,
						order: index
					}
				}),
				skipDuplicates: true
			})
		})

		return this.getById(product_id)
	}

	async getAll(dto: GetAllProductDto)
	async getAll(dto: GetAllProductDto, user_id?: string | null)
	async getAll(dto: GetAllProductDto, user_id?: string | null) {
		const { skip, take, page, limit } = this.paginationService.getPagination(
			dto,
			20
		)

		const whereClause = this.buildWhereFilter(dto)
		const orderBy = this.buildSortOrder(dto.sort)

		const [products, total] = await this.prisma.$transaction([
			this.prisma.product.findMany({
				where: whereClause,
				skip,
				take,
				orderBy,
				select: returnProductObject
			}),
			this.prisma.product.count({ where: whereClause })
		])

		let transformedProducts = this.transformProductsWithFullImageUrl(products)
		transformedProducts = await this.attachIsLiked(transformedProducts, user_id)

		return this.paginationService.createPaginatedResponse(
			transformedProducts,
			page,
			limit,
			total
		)
	}

	async getFiltersMeta(dto?: GetAllProductDto) {
		const whereClause = dto
			? this.buildWhereFilter(dto)
			: { is_available: true }
		const agg = await this.prisma.product.aggregate({
			where: whereClause,
			_min: { price: true },
			_max: { price: true }
		})

		return {
			minPrice: agg._min.price ?? 0,
			maxPrice: agg._max.price ?? 0
		}
	}

	async getCategoriesMeta(dto?: GetAllProductDto): Promise<{
		categoriesTree: Array<{
			id: string
			name: string
			slug: string
			parent_id: string | null
			children: Array<{
				id: string
				name: string
				slug: string
				parent_id: string | null
				children: any[]
			}>
		}>
	}> {
		const whereClause = dto
			? this.buildWhereFilter(dto)
			: { is_available: true }

		// Get all categories used by the filtered product set
		const usedCategories = await this.prisma.product.findMany({
			where: whereClause,
			select: {
				category: {
					select: {
						id: true,
						name: true,
						slug: true,
						parent_id: true,
						parent: {
							select: {
								id: true,
								name: true,
								slug: true,
								parent_id: true
							}
						}
					}
				}
			}
		})

		const used = usedCategories.map(p => p.category).filter(Boolean) as Array<{
			id: string
			name: string
			slug: string
			parent_id: string | null
			parent?: any
		}>

		// Build root->children tree but only for categories that appear in products.
		const rootMap = new Map<
			string,
			{
				id: string
				name: string
				slug: string
				parent_id: string | null
				children: any[]
			}
		>()
		const childByRoot = new Map<
			string,
			Map<
				string,
				{
					id: string
					name: string
					slug: string
					parent_id: string | null
					children: any[]
				}
			>
		>()

		for (const cat of used) {
			const parent = (cat as any).parent as
				| {
						id: string
						name: string
						slug: string
						parent_id: string | null
				  }
				| null
				| undefined

			// If category has a parent, treat it as subcategory and parent as root.
			if (parent) {
				if (!rootMap.has(parent.id)) {
					rootMap.set(parent.id, {
						id: parent.id,
						name: parent.name,
						slug: parent.slug,
						parent_id: parent.parent_id ?? null,
						children: []
					})
				}

				if (!childByRoot.has(parent.id)) {
					childByRoot.set(parent.id, new Map())
				}
				const childMap = childByRoot.get(parent.id)!
				if (!childMap.has(cat.id)) {
					childMap.set(cat.id, {
						id: cat.id,
						name: cat.name,
						slug: cat.slug,
						parent_id: cat.parent_id ?? null,
						children: []
					})
				}
			} else {
				// Category is itself a root category used by products
				if (!rootMap.has(cat.id)) {
					rootMap.set(cat.id, {
						id: cat.id,
						name: cat.name,
						slug: cat.slug,
						parent_id: null,
						children: []
					})
				}
			}
		}

		// attach children
		for (const [rootId, root] of rootMap.entries()) {
			const childMap = childByRoot.get(rootId)
			root.children = childMap ? Array.from(childMap.values()) : []
		}

		const tree = Array.from(rootMap.values()).sort((a, b) =>
			a.name.localeCompare(b.name)
		)
		for (const r of tree) {
			r.children = r.children.sort((a, b) => a.name.localeCompare(b.name))
		}

		return { categoriesTree: tree }
	}

	async getById(id: string, user_id?: string | null) {
		const product = await this.prisma.product.findUnique({
			where: { id },
			select: returnProductObject
		})

		if (!product) {
			throw new NotFoundException('Product not found')
		}

		if (!product.is_available) {
			throw new NotFoundException('Product not available')
		}

		const transformed = this.transformProductWithFullImageUrl(product)
		const [withIsLiked] = await this.attachIsLiked([transformed], user_id)
		return withIsLiked
	}

	async getByIdRaw(id: string) {
		const product = await this.prisma.product.findUnique({
			where: { id },
			select: returnProductObject
		})

		if (!product) {
			throw new NotFoundException('Product not found')
		}

		return product
	}

	async getSellerProducts(seller_id: string, dto: GetAllProductDto) {
		const { skip, take, page, limit } = this.paginationService.getPagination(
			dto,
			20
		)

		const whereClause: Prisma.ProductWhereInput = {
			seller_id,
			...this.buildWhereFilter(dto)
		}
		const orderBy = this.buildSortOrder(dto.sort)

		const [products, total] = await this.prisma.$transaction([
			this.prisma.product.findMany({
				where: whereClause,
				skip,
				take,
				orderBy,
				select: returnProductObject
			}),
			this.prisma.product.count({ where: whereClause })
		])

		const transformedProducts = this.transformProductsWithFullImageUrl(products)

		return this.paginationService.createPaginatedResponse(
			transformedProducts,
			page,
			limit,
			total
		)
	}

	async update(id: string, dto: UpdateProductDto, user_id: string) {
		const product = await this.assertCanEditProduct(id, user_id)
		const category_id = dto.category_id
			? await this.categoryService.resolveCategoryIdOrThrow(dto.category_id)
			: undefined

		// Validate that discounted price is higher than regular price
		const currentPrice = dto.price !== undefined ? dto.price : product.price
		if (dto.discounted_price !== undefined && dto.discounted_price !== null) {
			if (dto.discounted_price <= currentPrice) {
				throw new BadRequestException(
					'Discounted price must be higher than regular price'
				)
			}
		}

		// Generate new slug if title changed
		let slug = product.slug
		if (dto.title && dto.title !== product.title) {
			slug = slugify(dto.title)
			const existingProduct = await this.prisma.product.findUnique({
				where: { slug }
			})

			if (existingProduct) {
				throw new BadRequestException('Product with this title already exists')
			}
		}

		const { specifications, ...dtoData } = dto

		const updatedProduct = await this.prisma.$transaction(async tx => {
			if (specifications) {
				await tx.productSpecification.deleteMany({
					where: { product_id: id }
				})
				const filtered = specifications.filter(s => s.key && s.value)
				if (filtered.length) {
					await tx.productSpecification.createMany({
						data: filtered.map((s, index) => ({
							product_id: id,
							key: s.key,
							value: s.value,
							order: index
						}))
					})
				}
			}

			return tx.product.update({
				where: { id },
				data: {
					...dtoData,
					...(category_id !== undefined ? { category_id } : {}),
					slug
				}
			})
		})

		if (!updatedProduct) {
			throw new BadRequestException('Failed to update product')
		}
	}

	async delete(id: string, seller_id: string) {
		const product = await this.checkProductExists(id)

		if (product.seller_id !== seller_id) {
			throw new BadRequestException('You cannot delete this product')
		}

		const ordersCount = await this.prisma.orderItem.count({
			where: { product_id: id }
		})

		if (ordersCount > 0) {
			throw new BadRequestException('Cannot delete product included in orders')
		}

		const deletedProduct = await this.prisma.product.delete({ where: { id } })

		if (!deletedProduct) {
			throw new BadRequestException('Failed to delete product')
		}
	}

	async adminDelete(id: string) {
		await this.checkProductExists(id)

		const ordersCount = await this.prisma.orderItem.count({
			where: { product_id: id }
		})

		if (ordersCount > 0) {
			throw new BadRequestException('Cannot delete product included in orders')
		}

		const deletedProduct = await this.prisma.product.delete({ where: { id } })

		if (!deletedProduct) {
			throw new BadRequestException('Failed to delete product')
		}

		return deletedProduct
	}

	async getBySlug(slug: string, user_id?: string | null) {
		const product = await this.prisma.product.findUnique({
			where: { slug },
			select: returnProductObject
		})

		if (!product) {
			throw new NotFoundException('Product not found')
		}

		const transformed = this.transformProductWithFullImageUrl(product)
		const [withIsLiked] = await this.attachIsLiked([transformed], user_id)

		return withIsLiked
	}

	async decrementQuantity(product_id: string, amount: number) {
		const product = await this.prisma.product.findUnique({
			where: { id: product_id },
			select: { quantity: true }
		})

		if (!product) {
			throw new NotFoundException('Product not found')
		}

		if (product.quantity < amount) {
			throw new BadRequestException(
				`Not enough items in stock. Available: ${product.quantity}`
			)
		}

		const updatedProduct = await this.prisma.product.update({
			where: { id: product_id },
			data: { quantity: { decrement: amount } }
		})

		if (!updatedProduct) {
			throw new BadRequestException('Failed to change product quantity')
		}
	}

	async duplicateProduct(id: string, seller_id: string) {
		// Get the original product with all its data
		const originalProduct = await this.prisma.product.findUnique({
			where: { id },
			include: {
				images: { orderBy: { order: 'asc' } },
				specifications: { orderBy: { order: 'asc' } }
			}
		})

		if (!originalProduct) {
			throw new NotFoundException('Product not found')
		}

		// Check if the user owns this product
		if (originalProduct.seller_id !== seller_id) {
			throw new BadRequestException('You can only duplicate your own products')
		}

		// Check if there are any other products with the same title
		const existingProducts = await this.prisma.product.findMany({
			where: {
				title: { startsWith: `${originalProduct.title} (Copy)` },
				seller_id
			}
		})

		let copyNumber = 1
		while (
			existingProducts.some(
				product =>
					slugify(product.title) ===
					slugify(`${originalProduct.title} (Copy) ${copyNumber}`)
			)
		) {
			copyNumber++
		}

		// Create the duplicated product
		const duplicatedProduct = await this.prisma.$transaction(async tx => {
			const newProduct = await tx.product.create({
				data: {
					title: `${originalProduct.title} (Copy ${copyNumber})`,
					description: originalProduct.description,
					price: originalProduct.price,
					discounted_price: originalProduct.discounted_price,
					quantity: originalProduct.quantity,
					category_id: originalProduct.category_id,
					seller_id,
					slug: slugify(`${originalProduct.title} (Copy ${copyNumber})`)
				}
			})

			// Duplicate images
			if (originalProduct.images.length > 0) {
				await tx.productImage.createMany({
					data: originalProduct.images.map(img => ({
						product_id: newProduct.id,
						url: img.url,
						order: img.order
					}))
				})
			}

			// Duplicate specifications
			if (originalProduct.specifications.length > 0) {
				await tx.productSpecification.createMany({
					data: originalProduct.specifications.map(spec => ({
						product_id: newProduct.id,
						key: spec.key,
						value: spec.value,
						order: spec.order
					}))
				})
			}

			return newProduct
		})

		return duplicatedProduct
	}

	private buildWhereFilter(dto: GetAllProductDto): Prisma.ProductWhereInput {
		const filters: Prisma.ProductWhereInput = {
			is_available: true // Only show available products
		}

		if (dto.min_price !== undefined || dto.max_price !== undefined) {
			filters.price = {
				...(dto.min_price !== undefined ? { gte: dto.min_price } : {}),
				...(dto.max_price !== undefined ? { lte: dto.max_price } : {})
			}
		}

		if (dto.search) {
			filters.OR = [
				{ title: { contains: dto.search, mode: 'insensitive' } },
				{ description: { contains: dto.search, mode: 'insensitive' } }
			]
		}

		const categorySlugs: string[] = [
			...(dto.category_slugs ?? []),
			...(dto.subcategory_slugs ?? [])
		].filter(Boolean)

		if (categorySlugs.length) {
			const uniq = Array.from(new Set(categorySlugs))
			filters.category = {
				OR: [{ slug: { in: uniq } }, { parent: { slug: { in: uniq } } }]
			}
		}

		const sellerIds = Array.from(
			new Set([
				...(dto.seller_ids ?? []),
				...(dto.seller_id ? [dto.seller_id] : [])
			])
		).filter(Boolean)
		if (sellerIds.length === 1) filters.seller_id = sellerIds[0]
		else if (sellerIds.length > 1) filters.seller_id = { in: sellerIds }

		return filters
	}

	private buildSortOrder(
		sort?: EnumProductSort
	): Prisma.ProductOrderByWithRelationInput {
		switch (sort) {
			case EnumProductSort.OLDEST:
				return { created_at: 'asc' }
			case EnumProductSort.PRICE_LOW_HIGH:
				return { price: 'asc' }
			case EnumProductSort.PRICE_HIGH_LOW:
				return { price: 'desc' }
			case EnumProductSort.NAME_A_Z:
				return { title: 'asc' }
			case EnumProductSort.NAME_Z_A:
				return { title: 'desc' }
			case EnumProductSort.POPULARITY:
				return { popularity_score: 'desc' } as any
			case EnumProductSort.NEWEST:
			default:
				return { created_at: 'desc' }
		}
	}

	private async checkProductExists(id: string) {
		const product = await this.prisma.product.findUnique({
			where: { id }
		})

		if (!product) {
			throw new NotFoundException('Product not found')
		}

		return product
	}

	private transformProductWithFullImageUrl(product: any) {
		return {
			...product,
			images: Array.isArray(product.images)
				? product.images.map((img: any) => ({
						...img,
						url: img.url.startsWith('http')
							? img.url
							: `${this.configService.get(Variable.SERVER_URL)}${img.url}`
					}))
				: product.images
		}
	}

	private transformProductsWithFullImageUrl(products: any[]) {
		return products.map(product =>
			this.transformProductWithFullImageUrl(product)
		)
	}

	private async assertCanEditProduct(product_id: string, user_id: string) {
		const user = await this.prisma.user.findUnique({
			where: { id: user_id },
			select: { id: true, role: true }
		})

		if (!user) {
			throw new NotFoundException('User not found')
		}

		const product = await this.prisma.product.findUnique({
			where: { id: product_id },
			select: {
				id: true,
				seller_id: true,
				price: true,
				slug: true,
				title: true
			}
		})

		if (!product) {
			throw new NotFoundException('Product not found')
		}

		if (user.role !== Role.ADMIN && product.seller_id !== user_id) {
			throw new BadRequestException('You cannot edit this product')
		}

		return product
	}

	private async attachIsLiked<T extends { id: string }>(
		products: T[],
		user_id?: string | null
	) {
		if (!user_id) return products
		if (!products.length) return products

		const liked = await this.prisma.wishlistItem.findMany({
			where: {
				wishlist: { user_id },
				product_id: { in: products.map(p => p.id) }
			},
			select: { product_id: true }
		})

		const likedSet = new Set(liked.map(l => l.product_id))
		return products.map(p => ({ ...p, is_liked: likedSet.has(p.id) }))
	}
}
