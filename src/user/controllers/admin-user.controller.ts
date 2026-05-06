import {
	Body,
	Controller,
	Delete,
	Get,
	HttpCode,
	Param,
	Patch,
	Post,
	Put,
	Query,
	UsePipes,
	ValidationPipe
} from '@nestjs/common'

import { Role } from 'prisma/generated/prisma'

import { Auth } from 'src/auth/decorators/auth.decorator'
import { Roles } from 'src/auth/decorators/roles.decorator'

import { CreateUserDto } from '../dto/create-user.dto'
import { GetAllUserDto } from '../dto/get-all-user.dto'
import { UpdateUserRoleDto } from '../dto/update-user-role.dto'
import { UpdateUserDto } from '../dto/update-user.dto'
import { UserService } from '../user.service'

@Auth()
@Roles(Role.ADMIN)
@Controller('admin/users')
export class AdminUserController {
	constructor(private readonly userService: UserService) {}

	@HttpCode(200)
	@Post()
	@UsePipes(new ValidationPipe({ whitelist: true, transform: true }))
	async createUser(@Body() data: CreateUserDto) {
		return this.userService.createUser(data)
	}

	@HttpCode(200)
	@Put(':user_id')
	async updateUser(
		@Param('user_id') user_id: string,
		@Body() data: UpdateUserDto
	) {
		return this.userService.updateUser(user_id, data)
	}

	@HttpCode(200)
	@Get()
	async getAllUsers(
		@Query(new ValidationPipe({ transform: true }))
		paginationDto: GetAllUserDto
	) {
		return this.userService.getAllUsers(paginationDto)
	}

	@HttpCode(200)
	@Get(':user_id')
	async getUserById(@Param('user_id') user_id: string) {
		return await this.userService.getById(user_id)
	}

	@UsePipes(new ValidationPipe({ whitelist: true }))
	@HttpCode(200)
	@Patch(':user_id/role')
	async updateUserRole(
		@Param('user_id') user_id: string,
		@Body() dto: UpdateUserRoleDto
	) {
		await this.userService.updateUserRole(user_id, dto.role)
	}

	@HttpCode(200)
	@Delete(':user_id')
	async deleteUser(@Param('user_id') user_id: string) {
		await this.userService.deleteUser(user_id)
	}
}
