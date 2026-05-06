import {
	Body,
	Controller,
	Delete,
	Get,
	HttpCode,
	Param,
	Patch,
	Post,
	Query,
	UsePipes,
	ValidationPipe
} from '@nestjs/common'

import { Role } from 'prisma/generated/prisma'

import { Auth } from 'src/auth/decorators/auth.decorator'
import { Roles } from 'src/auth/decorators/roles.decorator'

import { CategoryService } from './category.service'
import { CreateCategoryDto } from './dto/create-category.dto'
import { GetAllCategoryDto } from './dto/get-all-category.dto'
import { ImportCategoryDto } from './dto/import-category.dto'
import { UpdateCategoryDto } from './dto/update-category.dto'

@Controller('categories')
export class CategoryController {
	constructor(private readonly categoryService: CategoryService) {}

	@HttpCode(200)
	@Get()
	async getAll(
		@Query(new ValidationPipe({ transform: true }))
		paginationDto: GetAllCategoryDto
	) {
		return await this.categoryService.getAll(paginationDto)
	}

	@Auth()
	@Roles(Role.ADMIN)
	@HttpCode(200)
	@Get('admin')
	async getAllAdmin(
		@Query(new ValidationPipe({ transform: true }))
		paginationDto: GetAllCategoryDto
	) {
		return await this.categoryService.getAllAdmin(paginationDto)
	}

	@HttpCode(200)
	@Get(':id')
	async getById(@Param('id') id: string) {
		return await this.categoryService.getById(id)
	}

	// Admin-only routes
	@Auth()
	@Roles(Role.ADMIN)
	@UsePipes(new ValidationPipe({ whitelist: true }))
	@HttpCode(200)
	@Post()
	async create(@Body() dto: CreateCategoryDto) {
		await this.categoryService.create(dto)
	}

	@Auth()
	@Roles(Role.ADMIN)
	@UsePipes(new ValidationPipe({ whitelist: true }))
	@HttpCode(200)
	@Patch(':id')
	async update(@Param('id') id: string, @Body() dto: UpdateCategoryDto) {
		await this.categoryService.update(id, dto)
	}

	@Auth()
	@Roles(Role.ADMIN)
	@HttpCode(200)
	@Delete(':id')
	async delete(@Param('id') id: string) {
		await this.categoryService.delete(id)
	}

	@Auth()
	@Roles(Role.ADMIN)
	@UsePipes(new ValidationPipe({ whitelist: true }))
	@HttpCode(200)
	@Post('import')
	async import(@Body() dto: ImportCategoryDto[]) {
		return this.categoryService.import(dto)
	}
}
