import { ConfigService } from '@nestjs/config'
import { JwtService } from '@nestjs/jwt'
import {
	ConnectedSocket,
	MessageBody,
	OnGatewayConnection,
	OnGatewayDisconnect,
	SubscribeMessage,
	WebSocketGateway,
	WebSocketServer
} from '@nestjs/websockets'
import { Server, Socket } from 'socket.io'

import { Variable } from 'src/auth/enums/env.enum'

import { ChatService } from './chat.service'

@WebSocketGateway({
	cors: {
		origin: JSON.parse(process.env.ACCESS_ORIGINS || '[]'),
		credentials: true
	},
	namespace: '/chat'
})
export class ChatGateway implements OnGatewayConnection, OnGatewayDisconnect {
	@WebSocketServer()
	server: Server

	private userSockets = new Map<string, Set<string>>() // userId -> socketIds

	constructor(
		private readonly chatService: ChatService,
		private readonly jwtService: JwtService,
		private readonly configService: ConfigService
	) {}

	async handleConnection(client: Socket) {
		try {
			const token = client.handshake.auth.token
			if (!token) return client.disconnect()

			const payload = await this.jwtService.verifyAsync(token, {
				secret: this.configService.get(Variable.ACCESS_TOKEN_SECRET)
			})

			const userId = payload.id as string
			client.data.userId = userId

			let sockets = this.userSockets.get(userId)
			if (!sockets) {
				sockets = new Set()
				this.userSockets.set(userId, sockets)
			}
			sockets.add(client.id)

			client.join(`user:${userId}`)

			const conversations =
				await this.chatService.getUserConversationsForGateway(userId)

			conversations.forEach(conv => {
				client.join(`conversation:${conv.id}`)
			})

			console.log(`User ${userId} connected (${client.id})`)
		} catch {
			client.disconnect()
		}
	}

	handleDisconnect(client: Socket) {
		const userId = client.data.userId as string | undefined
		if (!userId) return

		const sockets = this.userSockets.get(userId)
		if (sockets) {
			sockets.delete(client.id)
			if (sockets.size === 0) {
				this.userSockets.delete(userId)
			}
		}

		console.log(`User ${userId} disconnected (${client.id})`)
	}

	@SubscribeMessage('sendMessage')
	async handleMessage(
		@MessageBody() data: { conversationId: string; content: string },
		@ConnectedSocket() client: Socket
	) {
		const userId = client.data.userId
		if (!userId) return

		try {
			const message = await this.chatService.createMessage(
				data.conversationId,
				userId,
				data.content
			)

			// Emit to all participants in the conversation
			this.server
				.to(`conversation:${data.conversationId}`)
				.emit('newMessage', message)

			// Send notification to offline users
			const conversation = await this.chatService.getConversationForGateway(
				data.conversationId
			)
			const recipientIds = [
				conversation.customer_id,
				conversation.seller_id,
				conversation.admin_id
			].filter(id => id && id !== userId)

			recipientIds.forEach(recipientId => {
				if (!recipientId) return
				if (!this.userSockets.has(recipientId)) {
					// User is offline, could send email/push notification here
					console.log(`User ${recipientId} is offline, message saved`)
				}
			})

			return { success: true, message }
		} catch (error) {
			console.error('Error sending message:', error)
			return { success: false, error: error.message }
		}
	}

	@SubscribeMessage('markAsRead')
	async handleMarkAsRead(
		@MessageBody() data: { conversationId: string },
		@ConnectedSocket() client: Socket
	) {
		const userId = client.data.userId
		if (!userId) return

		try {
			await this.chatService.markConversationAsRead(data.conversationId, userId)

			// Notify other participants that messages were read
			this.server
				.to(`conversation:${data.conversationId}`)
				.emit('messagesRead', {
					conversationId: data.conversationId,
					userId
				})

			return { success: true }
		} catch (error) {
			console.error('Error marking as read:', error)
			return { success: false, error: error.message }
		}
	}

	@SubscribeMessage('typing')
	async handleTyping(
		@MessageBody() data: { conversationId: string; isTyping: boolean },
		@ConnectedSocket() client: Socket
	) {
		const userId = client.data.userId
		if (!userId) return

		// Broadcast typing status to other participants
		client.to(`conversation:${data.conversationId}`).emit('userTyping', {
			conversationId: data.conversationId,
			userId,
			isTyping: data.isTyping
		})
	}

	@SubscribeMessage('joinConversation')
	async handleJoinConversation(
		@MessageBody() data: { conversationId: string },
		@ConnectedSocket() client: Socket
	) {
		client.join(`conversation:${data.conversationId}`)
		return { success: true }
	}

	@SubscribeMessage('leaveConversation')
	async handleLeaveConversation(
		@MessageBody() data: { conversationId: string },
		@ConnectedSocket() client: Socket
	) {
		client.leave(`conversation:${data.conversationId}`)
		return { success: true }
	}

	// Helper method to notify specific user
	notifyUser(userId: string, event: string, data: any) {
		const sockets = this.userSockets.get(userId)
		if (!sockets) return

		for (const socketId of sockets) {
			this.server.to(socketId).emit(event, data)
		}
	}
}
