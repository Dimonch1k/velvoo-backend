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
import { CurrentUser } from 'src/auth/decorators/user.decorator'

import { CommentService } from './comment.service'
import {
	AddCommentImagesDto,
	ReplaceCommentImageDto
} from './dto/comment-images.dto'
import { CreateCommentReplyDto } from './dto/create-comment-reply.dto'
import { CreateCommentDto } from './dto/create-comment.dto'
import { SetCommentReactionDto } from './dto/set-comment-reaction.dto'
import { UpdateCommentDto } from './dto/update-comment.dto'

@Controller('comments')
export class CommentController {
	constructor(private readonly commentService: CommentService) {}

	@HttpCode(200)
	@Get('product/:productId')
	async getByProductId(@Param('productId') productId: string) {
		return this.commentService.getByProductId(productId)
	}

	@Auth()
	@Roles(Role.CUSTOMER)
	@HttpCode(200)
	@Post()
	@UsePipes(new ValidationPipe())
	async create(
		@Body() dto: CreateCommentDto,
		@CurrentUser('id') userId: string
	) {
		return this.commentService.create(dto, userId)
	}

	@Auth()
	@HttpCode(200)
	@Post('reply')
	@UsePipes(new ValidationPipe())
	async createReply(
		@Body() dto: CreateCommentReplyDto,
		@CurrentUser('id') userId: string
	) {
		return this.commentService.createReply(dto, userId)
	}

	@Auth()
	@HttpCode(200)
	@Post(':id/images')
	@UsePipes(new ValidationPipe({ whitelist: true, transform: true }))
	async addImages(
		@Param('id') commentId: string,
		@CurrentUser('id') userId: string,
		@Body() dto: AddCommentImagesDto
	) {
		return this.commentService.addImages(commentId, userId, dto.urls)
	}

	@Auth()
	@HttpCode(200)
	@Delete(':commentId/images/:imageId')
	async deleteImage(
		@Param('commentId') commentId: string,
		@Param('imageId') imageId: string,
		@CurrentUser('id') userId: string
	) {
		return this.commentService.deleteCommentImage(commentId, imageId, userId)
	}

	@Auth()
	@HttpCode(200)
	@Put(':commentId/images/:imageId')
	@UsePipes(new ValidationPipe({ whitelist: true, transform: true }))
	async replaceImage(
		@Param('commentId') commentId: string,
		@Param('imageId') imageId: string,
		@CurrentUser('id') userId: string,
		@Body() dto: ReplaceCommentImageDto
	) {
		return this.commentService.replaceCommentImage(
			commentId,
			imageId,
			userId,
			dto.url
		)
	}

	@Auth()
	@HttpCode(200)
	@Post(':id/reaction')
	@UsePipes(new ValidationPipe())
	async setReaction(
		@Param('id') commentId: string,
		@Body() dto: SetCommentReactionDto,
		@CurrentUser('id') userId: string
	) {
		return this.commentService.setReaction(commentId, userId, dto.type)
	}

	@Auth()
	@HttpCode(200)
	@Get('my')
	async getUserComments(@CurrentUser('id') userId: string) {
		return this.commentService.getUserComments(userId)
	}

	@Auth()
	@HttpCode(200)
	@Put(':id')
	@UsePipes(new ValidationPipe())
	async update(
		@Param('id') id: string,
		@Body() dto: UpdateCommentDto,
		@CurrentUser('id') userId: string
	) {
		return this.commentService.update(id, dto, userId)
	}

	@Auth()
	@HttpCode(200)
	@Delete(':id')
	async delete(@Param('id') id: string, @CurrentUser('id') userId: string) {
		return this.commentService.delete(id, userId)
	}

	@Auth()
	@Roles(Role.ADMIN)
	@HttpCode(200)
	@Post('recalculate/:productId')
	async recalculateRating(@Param('productId') productId: string) {
		return this.commentService.recalculateProductRating(productId)
	}
}
