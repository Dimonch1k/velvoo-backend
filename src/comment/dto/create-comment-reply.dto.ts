import { IsNotEmpty, IsString } from 'class-validator'

export class CreateCommentReplyDto {
	@IsString({ message: 'Content must be a string' })
	@IsNotEmpty({ message: 'Content is required' })
	content: string

	@IsString({ message: 'Parent ID must be a string' })
	@IsNotEmpty({ message: 'Parent ID is required' })
	parent_id: string
}
