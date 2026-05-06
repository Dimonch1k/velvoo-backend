import { BadRequestException } from '@nestjs/common'
import { Transform } from 'class-transformer'
import { IsNotEmpty, IsNumber, IsString, Max, Min } from 'class-validator'

export class CreateCommentDto {
	@IsString({ message: 'Content must be a string' })
	@IsNotEmpty({ message: 'Content is required' })
	content: string

	@Transform(({ value }) => {
		const number = parseInt(value)
		if (isNaN(number)) {
			throw new BadRequestException('Rating must be a number')
		}
		return number
	})
	@IsNumber({}, { message: 'Rating must be a number' })
	@IsNotEmpty({ message: 'Rating is required' })
	@Min(1, { message: 'Rating must be at least 1' })
	@Max(5, { message: 'Rating must be at most 5' })
	rating: number

	@IsString({ message: 'Product ID must be a string' })
	@IsNotEmpty({ message: 'Product ID is required' })
	product_id: string
}
