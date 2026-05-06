import {
	Controller,
	Get,
	HttpCode,
	Query,
	ValidationPipe
} from '@nestjs/common'

import { Role } from 'prisma/generated/prisma'

import { Auth } from 'src/auth/decorators/auth.decorator'
import { Roles } from 'src/auth/decorators/roles.decorator'
import { CurrentUser } from 'src/auth/decorators/user.decorator'

import { AnalyticsService } from './analytics.service'
import { DateRangeDto } from './dto/date-range.dto'

@Auth()
@Controller('analytics')
export class AnalyticsController {
	constructor(private readonly analyticsService: AnalyticsService) {}

	@Roles(Role.SELLER)
	@HttpCode(200)
	@Get('seller/dashboard')
	async getSellerDashboard(
		@CurrentUser('id') seller_id: string,
		@Query(new ValidationPipe({ transform: true })) dto: DateRangeDto
	) {
		return this.analyticsService.getSellerDashboard(seller_id, dto)
	}

	@Roles(Role.ADMIN)
	@HttpCode(200)
	@Get('admin/dashboard')
	async getAdminDashboard(
		@Query(new ValidationPipe({ transform: true })) dto: DateRangeDto
	) {
		return this.analyticsService.getAdminDashboard(dto)
	}
}
