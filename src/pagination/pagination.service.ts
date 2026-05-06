import { Injectable } from '@nestjs/common'

import { PaginationDto } from './pagination.dto'

export interface PaginationResult {
	skip: number
	take: number
	page: number
	limit: number
}

export interface PaginationMeta {
	page: number
	limit: number
	total: number
	total_pages: number
	has_next_page: boolean
	has_prev_page: boolean
}

@Injectable()
export class PaginationService {
	getPagination(dto: PaginationDto, defaultLimit = 20): PaginationResult {
		const page = dto.page || 1
		const limit = dto.limit || defaultLimit

		const skip = (page - 1) * limit

		return {
			skip,
			take: limit,
			page,
			limit
		}
	}

	createMeta(page: number, limit: number, total: number): PaginationMeta {
		const total_pages = Math.ceil(total / limit)

		return {
			page,
			limit,
			total,
			total_pages,
			has_next_page: page < total_pages,
			has_prev_page: page > 1
		}
	}

	createPaginatedResponse<T>(
		data: T[],
		page: number,
		limit: number,
		total: number
	) {
		return {
			data,
			meta: this.createMeta(page, limit, total)
		}
	}
}
