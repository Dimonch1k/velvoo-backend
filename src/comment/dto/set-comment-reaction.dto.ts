import { IsEnum } from 'class-validator'

import { CommentReactionType } from 'prisma/generated/prisma'

export class SetCommentReactionDto {
	@IsEnum(CommentReactionType, {
		message: `Invalid reaction type. Available: ${Object.values(CommentReactionType).join(', ')}`
	})
	type: CommentReactionType
}
