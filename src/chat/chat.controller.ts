import {
	Body,
	Controller,
	Delete,
	Get,
	HttpCode,
	Param,
	Post,
	Query,
	UsePipes,
	ValidationPipe
} from '@nestjs/common'

import { Role } from 'prisma/generated/prisma'

import { Auth } from 'src/auth/decorators/auth.decorator'
import { CurrentUser } from 'src/auth/decorators/user.decorator'

import { ChatGateway } from './chat.gateway'
import { ChatService } from './chat.service'
import { CreateConversationDto } from './dto/create-conversation.dto'
import { GetAllConversationsDto } from './dto/get-all-conversations.dto'
import { GetMessagesDto } from './dto/get-messages.dto'

@Auth()
@Controller('chats')
export class ChatController {
	constructor(
		private readonly chatService: ChatService,
		private readonly chatGateway: ChatGateway
	) {}

	@UsePipes(new ValidationPipe({ whitelist: true }))
	@HttpCode(200)
	@Post('conversations')
	async createConversation(
		@CurrentUser('id') userId: string,
		@CurrentUser('role') userRole: string,
		@Body() dto: CreateConversationDto
	) {
		const conversation = await this.chatService.getOrCreateConversation(
			{
				id: userId,
				role: userRole as Role
			},
			dto
		)

		const recipients = [
			conversation.customer_id,
			conversation.seller_id,
			conversation.admin_id
		].filter((id): id is string => Boolean(id) && id !== userId)

		recipients.forEach(recipientId => {
			this.chatGateway.notifyUser(recipientId, 'conversationCreated', {
				id: conversation.id
			})
		})

		return conversation
	}

	@HttpCode(200)
	@Get('conversations')
	async getUserConversations(
		@CurrentUser('id') userId: string,
		@Query(new ValidationPipe({ transform: true }))
		paginationDto: GetAllConversationsDto
	) {
		return this.chatService.getUserConversations(userId, paginationDto)
	}

	@HttpCode(200)
	@Get('conversations/:id')
	async getConversation(
		@Param('id') conversationId: string,
		@CurrentUser('id') userId: string
	) {
		return this.chatService.getConversation(conversationId, userId)
	}

	@HttpCode(200)
	@Get('conversations/:id/messages')
	async getMessages(
		@Param('id') conversationId: string,
		@CurrentUser('id') userId: string,
		@Query(new ValidationPipe({ transform: true }))
		paginationDto: GetMessagesDto
	) {
		return this.chatService.getMessages(conversationId, userId, paginationDto)
	}

	@HttpCode(200)
	@Post('conversations/:id/read')
	async markAsRead(
		@Param('id') conversationId: string,
		@CurrentUser('id') userId: string
	) {
		await this.chatService.markConversationAsRead(conversationId, userId)
		return { success: true }
	}

	@HttpCode(200)
	@Get('unread-count')
	async getUnreadCount(@CurrentUser('id') userId: string) {
		return this.chatService.getUnreadCount(userId)
	}

	@HttpCode(200)
	@Delete('conversations/:id')
	async deleteConversation(
		@Param('id') conversationId: string,
		@CurrentUser('id') userId: string
	) {
		await this.chatService.deleteConversation(conversationId, userId)
	}
}
