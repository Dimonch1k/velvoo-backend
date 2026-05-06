import { Type } from 'class-transformer'
import { IsDate, IsEnum, IsOptional } from 'class-validator'

export enum AnalyticsInterval {
	DAY = 'day',
	WEEK = 'week',
	MONTH = 'month'
}

export class DateRangeDto {
	@IsOptional()
	@Type(() => Date)
	@IsDate()
	start_date?: Date

	@IsOptional()
	@Type(() => Date)
	@IsDate()
	end_date?: Date

	@IsOptional()
	@IsEnum(AnalyticsInterval)
	interval?: AnalyticsInterval = AnalyticsInterval.DAY
}
