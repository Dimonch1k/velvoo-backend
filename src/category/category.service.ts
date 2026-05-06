import {
	BadRequestException,
	ConflictException,
	Injectable,
	NotFoundException
} from '@nestjs/common'

import { PaginationService } from 'src/pagination/pagination.service'
import { PrismaService } from 'src/prisma.service'
import { slugify } from 'src/utils/slug.util'

import { CreateCategoryDto } from './dto/create-category.dto'
import { GetAllCategoryDto } from './dto/get-all-category.dto'
import { ImportCategoryDto } from './dto/import-category.dto'
import { UpdateCategoryDto } from './dto/update-category.dto'
import { returnCategoryObject } from './return-category.object'

@Injectable()
export class CategoryService {
	constructor(
		private readonly prisma: PrismaService,
		private readonly paginationService: PaginationService
	) {}

	async create(dto: CreateCategoryDto) {
		const slug = dto.slug || slugify(dto.name)
		const categoryBySlug = await this.getBySlug(slug)

		if (categoryBySlug) {
			throw new ConflictException('Category with this slug already exists')
		}

		// Also check by name to be safe/consistent?
		const categoryByName = await this.getByName(dto.name)
		if (categoryByName) {
			throw new ConflictException('Category with this name already exists')
		}

		const parent_id = await this.normalizeParentId(dto.parent_id)

		return this.prisma.category.create({
			data: {
				name: dto.name,
				slug,
				parent_id
			}
		})
	}

	async import(dtos: ImportCategoryDto[]) {
		for (const dto of dtos) {
			const slug = slugify(dto.title)

			let root = await this.prisma.category.findUnique({
				where: { slug }
			})

			if (!root) {
				root = await this.prisma.category.create({
					data: {
						name: dto.title,
						slug
					}
				})
			}

			if (dto.children) {
				for (const child of dto.children) {
					const childSlug = slugify(child.title)

					const existing = await this.prisma.category.findUnique({
						where: { slug: childSlug }
					})

					if (!existing) {
						await this.prisma.category.create({
							data: {
								name: child.title,
								slug: childSlug,
								parent_id: root.id
							}
						})
					}
				}
			}
		}

		return { message: 'Categories imported successfully' }
	}

	async getAll(paginationDto?: GetAllCategoryDto) {
		// Backward compatible: if no paginationDto passed (or missing page/limit), return paginated response
		// that matches the frontend's expected { data, meta } shape.
		const { skip, take, page, limit } = this.paginationService.getPagination(
			paginationDto || {},
			20
		)

		const [categories, total] = await Promise.all([
			this.prisma.category.findMany({
				where: {
					name: paginationDto?.search
						? {
								contains: paginationDto.search,
								mode: 'insensitive'
							}
						: undefined
				},
				skip,
				take,
				orderBy: { created_at: 'asc' },
				select: returnCategoryObject
			}),
			this.prisma.category.count({
				where: {
					name: paginationDto?.search
						? {
								contains: paginationDto.search,
								mode: 'insensitive'
							}
						: undefined
				}
			})
		])

		return this.paginationService.createPaginatedResponse(
			categories,
			page,
			limit,
			total
		)
	}

	async getAllAdmin(paginationDto: GetAllCategoryDto) {
		const { skip, take, page, limit } = this.paginationService.getPagination(
			paginationDto,
			20
		)

		const [categories, total] = await Promise.all([
			this.prisma.category.findMany({
				where: {
					name: {
						contains: paginationDto.search,
						mode: 'insensitive'
					}
				},
				skip,
				take,
				orderBy: { created_at: 'asc' },
				select: returnCategoryObject
			}),
			this.prisma.category.count({
				where: {
					name: {
						contains: paginationDto.search,
						mode: 'insensitive'
					}
				}
			})
		])

		return this.paginationService.createPaginatedResponse(
			categories,
			page,
			limit,
			total
		)
	}

	async getById(id: string) {
		const category = await this.prisma.category.findUnique({
			where: { id },
			select: returnCategoryObject
		})

		if (!category) {
			throw new NotFoundException('Category not found')
		}

		return category
	}

	async getBySlug(slug: string) {
		return this.prisma.category.findUnique({
			where: { slug },
			select: returnCategoryObject
		})
	}

	async resolveCategoryIdOrThrow(
		reference: string,
		errorMessage: string = 'Category not found'
	) {
		const category = await this.findCategoryReference(reference)
		if (!category) {
			throw new NotFoundException(errorMessage)
		}

		return category.id
	}

	async update(id: string, dto: UpdateCategoryDto) {
		const category = await this.prisma.category.findUnique({
			where: { id },
			select: {
				id: true,
				parent_id: true,
				_count: {
					select: {
						children: true
					}
				}
			}
		})

		if (!category) {
			throw new NotFoundException('Category not found')
		}

		if (dto.name) {
			const existingCategory = await this.getByName(dto.name)
			if (existingCategory && existingCategory.id !== id) {
				throw new ConflictException('Category with this name already exists')
			}
		}

		if (dto.slug) {
			const existingSlug = await this.getBySlug(dto.slug)
			if (existingSlug && existingSlug.id !== id) {
				throw new ConflictException('Category with this slug already exists')
			}
		}

		const data: Record<string, any> = { ...dto }

		if (dto.parent_id !== undefined) {
			const parent_id = await this.normalizeParentId(dto.parent_id, id)

			if (parent_id && category._count.children > 0) {
				throw new BadRequestException(
					'Categories with child categories must remain root categories'
				)
			}

			data.parent_id = parent_id
		}

		const updatedCategory = await this.prisma.category.update({
			where: { id },
			data
		})

		if (!updatedCategory) {
			throw new BadRequestException('Failed to update category')
		}
	}

	async delete(id: string) {
		const categoryWithProducts = await this.prisma.category.findUnique({
			where: { id },
			include: { _count: { select: { products: true, children: true } } }
		})

		if (!categoryWithProducts) {
			throw new NotFoundException('Category not found')
		}

		if (categoryWithProducts._count.children > 0) {
			throw new BadRequestException(
				'Cannot delete category containing child categories'
			)
		}

		if (categoryWithProducts && categoryWithProducts._count.products > 0) {
			throw new BadRequestException(
				'Cannot delete category containing products'
			)
		}

		const deletedCategory = await this.prisma.category.delete({
			where: { id }
		})

		if (!deletedCategory) {
			throw new BadRequestException('Failed to delete category')
		}
	}

	private async getByName(name: string) {
		return this.prisma.category.findUnique({
			where: { name }
		})
	}

	private async findCategoryReference(reference: string) {
		return this.prisma.category.findFirst({
			where: {
				OR: [{ id: reference }, { slug: reference }]
			},
			select: {
				id: true,
				parent_id: true
			}
		})
	}

	private async normalizeParentId(
		parentReference: string | null | undefined,
		currentCategoryId?: string
	) {
		if (parentReference === undefined) return undefined
		if (parentReference === null || parentReference === '') return null

		const parent = await this.findCategoryReference(parentReference)
		if (!parent) {
			throw new NotFoundException('Parent category not found')
		}

		if (currentCategoryId && parent.id === currentCategoryId) {
			throw new BadRequestException('Category cannot be its own parent')
		}

		if (parent.parent_id) {
			throw new BadRequestException(
				'Only root categories can be selected as parent categories'
			)
		}

		return parent.id
	}
}
