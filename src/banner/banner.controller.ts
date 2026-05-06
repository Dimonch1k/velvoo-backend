import {
	Body,
	Controller,
	Delete,
	Get,
	HttpCode,
	Param,
	Post,
	Put,
	UsePipes,
	ValidationPipe
} from '@nestjs/common'

import { Role } from 'prisma/generated/prisma'

import { Auth } from 'src/auth/decorators/auth.decorator'
import { Roles } from 'src/auth/decorators/roles.decorator'

import { BannerService } from './banner.service'
import { BannerImageDto } from './dto/banner-image.dto'
import { ReorderBannersDto } from './dto/reorder-banners.dto'

@Controller()
export class BannerController {
	constructor(private readonly bannerService: BannerService) {}

	@HttpCode(200)
	@Get('banners')
	async getPublic() {
		return this.bannerService.getAllPublic()
	}

	@Auth()
	@Roles(Role.ADMIN)
	@HttpCode(200)
	@Get('admin/banners')
	async getAdmin() {
		return this.bannerService.getAllAdmin()
	}

	@Auth()
	@Roles(Role.ADMIN)
	@UsePipes(new ValidationPipe({ whitelist: true, transform: true }))
	@HttpCode(200)
	@Post('admin/banners')
	async create(@Body() dto: BannerImageDto) {
		return this.bannerService.createFromS3(dto)
	}

	@Auth()
	@Roles(Role.ADMIN)
	@UsePipes(new ValidationPipe({ whitelist: true, transform: true }))
	@HttpCode(200)
	@Put('admin/banners/:id/image')
	async replaceImage(@Param('id') id: string, @Body() dto: BannerImageDto) {
		return this.bannerService.replaceImageFromS3(id, dto)
	}

	@Auth()
	@Roles(Role.ADMIN)
	@UsePipes(new ValidationPipe({ whitelist: true, transform: true }))
	@HttpCode(200)
	@Put('admin/banners/reorder')
	async reorder(@Body() dto: ReorderBannersDto) {
		return this.bannerService.reorder(dto.banner_ids)
	}

	@Auth()
	@Roles(Role.ADMIN)
	@HttpCode(200)
	@Delete('admin/banners/:id')
	async delete(@Param('id') id: string) {
		return this.bannerService.delete(id)
	}
}
