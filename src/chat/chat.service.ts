import {
	BadRequestException,
	ForbiddenException,
	Injectable,
	NotFoundException
} from '@nestjs/common'

import { ConversationType, Prisma, Role } from 'prisma/generated/prisma'

import { PaginationService } from 'src/pagination/pagination.service'
import { PrismaService } from 'src/prisma.service'

import { CreateConversationDto } from './dto/create-conversation.dto'
import { GetAllConversationsDto } from './dto/get-all-conversations.dto'
import { GetMessagesDto } from './dto/get-messages.dto'
import { returnConversationObject } from './return-conversation.object'

@Injectable()
export class ChatService {
	constructor(
		private prisma: PrismaService,
		private paginationService: PaginationService
	) {}

	// Create or get conversation between users
	async getOrCreateConversation(
		actor: {
			id: string
			role: Role
		},
		dto: CreateConversationDto
	) {
		let customerId = dto.customer_id
		let adminId = dto.admin_id
		let sellerId = dto.seller_id
		let type = dto.type

		if (!type) {
			type =
				dto.admin_id || actor.role === Role.ADMIN
					? ConversationType.ADMIN_SUPPORT
					: ConversationType.SELLER_CUSTOMER
		}

		if (type === ConversationType.SELLER_CUSTOMER) {
			if (actor.role === Role.CUSTOMER) {
				customerId = actor.id
				if (!sellerId) {
					throw new BadRequestException('Seller ID is required')
				}
			} else if (actor.role === Role.SELLER) {
				sellerId = actor.id
				if (!customerId) {
					throw new BadRequestException('Customer ID is required')
				}
				if (!dto.order_id) {
					throw new BadRequestException(
						'Order ID is required to contact a customer'
					)
				}

				await this.assertSellerCanContactCustomer(
					actor.id,
					customerId,
					dto.order_id
				)
			} else {
				throw new ForbiddenException(
					'Only customers and sellers can create seller conversations'
				)
			}
		}

		// Auto-assign admin for support conversations
		if (type === ConversationType.ADMIN_SUPPORT) {
			if (actor.role === Role.CUSTOMER) {
				customerId = actor.id

				if (!adminId) {
					const availableAdmin = await this.prisma.user.findFirst({
						where: { role: Role.ADMIN },
						select: { id: true }
					})

					if (!availableAdmin) {
						throw new NotFoundException('No support staff available')
					}

					adminId = availableAdmin.id
				}
			} else if (actor.role === Role.ADMIN) {
				adminId = actor.id
				if (!customerId) {
					throw new BadRequestException('Customer ID is required')
				}
			} else {
				throw new ForbiddenException(
					'Only customers and admins can create support conversations'
				)
			}
		}

		if (customerId) {
			const customer = await this.prisma.user.findUnique({
				where: { id: customerId }
			})
			if (!customer) throw new NotFoundException('User not found')
			if (
				type === ConversationType.SELLER_CUSTOMER &&
				customer.role !== Role.CUSTOMER
			) {
				throw new BadRequestException(
					'Conversation customer must be a customer'
				)
			}
		}

		if (sellerId) {
			const seller = await this.prisma.user.findUnique({
				where: { id: sellerId }
			})
			if (!seller) throw new NotFoundException('Seller not found')
			if (
				type === ConversationType.SELLER_CUSTOMER &&
				seller.role !== Role.SELLER
			) {
				throw new BadRequestException('Conversation seller must be a seller')
			}
		}

		if (adminId) {
			const admin = await this.prisma.user.findUnique({
				where: { id: adminId }
			})
			if (!admin) throw new NotFoundException('Admin not found')
			if (
				type === ConversationType.ADMIN_SUPPORT &&
				admin.role !== Role.ADMIN
			) {
				throw new BadRequestException('Conversation admin must be an admin')
			}
		}

		if (!customerId) {
			throw new BadRequestException('Customer ID is required')
		}

		// Check if conversation already exists
		const existing = await this.prisma.conversation.findFirst({
			where: {
				customer_id: customerId,
				seller_id: sellerId || null,
				admin_id: adminId || null,
				type
			},
			select: returnConversationObject
		})

		if (existing) return existing

		// Create new conversation
		const createData: Prisma.ConversationUncheckedCreateInput = {
			customer_id: customerId,
			seller_id: sellerId,
			admin_id: adminId,
			type
		}

		return this.prisma.conversation.create({
			data: createData,
			select: returnConversationObject
		})
	}

	private async assertSellerCanContactCustomer(
		sellerId: string,
		customerId: string,
		orderId: string
	) {
		const order = await this.prisma.order.findUnique({
			where: { id: orderId },
			include: {
				items: {
					select: {
						product: {
							select: {
								seller_id: true
							}
						}
					}
				}
			}
		})

		if (!order) {
			throw new NotFoundException('Order not found')
		}

		const hasDirectSellerMatch = order.seller_id === sellerId
		const legacyAllItemsBelong =
			order.seller_id === null &&
			order.items.every(item => item.product.seller_id === sellerId)

		if (!hasDirectSellerMatch && !legacyAllItemsBelong) {
			throw new ForbiddenException('You do not have access to this order')
		}

		if (order.user_id !== customerId) {
			throw new ForbiddenException(
				'You can only contact the customer who placed this order'
			)
		}
	}

	// Get all conversations for a user with pagination
	async getUserConversations(
		userId: string,
		paginationDto: GetAllConversationsDto
	) {
		const user = await this.prisma.user.findUnique({ where: { id: userId } })
		if (!user) throw new NotFoundException('User not found')

		const { skip, take, page, limit } = this.paginationService.getPagination(
			paginationDto,
			20
		)

		const where: any = {}
		if (user.role === Role.CUSTOMER) {
			where.customer_id = userId
		} else if (user.role === Role.SELLER) {
			where.OR = [{ seller_id: userId }, { customer_id: userId }]
		} else if (user.role === Role.ADMIN) {
			where.OR = [{ admin_id: userId }, { customer_id: userId }]
		}

		const [conversations, total] = await Promise.all([
			this.prisma.conversation.findMany({
				where,
				select: {
					...returnConversationObject,
					_count: {
						select: {
							messages: {
								where: {
									is_read: false,
									sender_id: { not: userId }
								}
							}
						}
					}
				},
				orderBy: { updated_at: 'desc' },
				skip,
				take
			}),
			this.prisma.conversation.count({ where })
		])

		return this.paginationService.createPaginatedResponse(
			conversations,
			page,
			limit,
			total
		)
	}

	// Get single conversation
	async getConversation(conversationId: string, userId: string) {
		const conversation = await this.prisma.conversation.findUnique({
			where: { id: conversationId },
			select: {
				...returnConversationObject,
				_count: {
					select: {
						messages: {
							where: {
								is_read: false,
								sender_id: { not: userId }
							}
						}
					}
				}
			}
		})

		if (!conversation) {
			throw new NotFoundException('Conversation not found')
		}

		// Check if user is participant
		const isParticipant =
			conversation.customer.id === userId ||
			conversation.seller?.id === userId ||
			conversation.admin?.id === userId

		if (!isParticipant) {
			throw new ForbiddenException(
				'You are not a participant of this conversation'
			)
		}

		return conversation
	}

	// Get messages for a conversation with pagination
	async getMessages(
		conversationId: string,
		userId: string,
		paginationDto: GetMessagesDto
	) {
		// Check if user is participant
		await this.getConversation(conversationId, userId)

		const { skip, take, page, limit } = this.paginationService.getPagination(
			paginationDto,
			50
		)

		const [messages, total] = await Promise.all([
			this.prisma.message.findMany({
				where: { conversation_id: conversationId },
				include: {
					sender: {
						select: {
							id: true,
							first_name: true,
							last_name: true,
							avatar_url: true,
							role: true
						}
					}
				},
				orderBy: { created_at: 'desc' },
				skip,
				take
			}),
			this.prisma.message.count({
				where: { conversation_id: conversationId }
			})
		])

		return this.paginationService.createPaginatedResponse(
			messages.reverse(), // Oldest first
			page,
			limit,
			total
		)
	}

	// Create a message
	async createMessage(
		conversationId: string,
		senderId: string,
		content: string
	) {
		if (!content.trim()) {
			throw new BadRequestException('Message cannot be empty')
		}

		// Verify sender is participant
		await this.getConversation(conversationId, senderId)

		// Create message
		const message = await this.prisma.message.create({
			data: {
				conversation_id: conversationId,
				sender_id: senderId,
				content: content.trim()
			},
			include: {
				sender: {
					select: {
						id: true,
						first_name: true,
						last_name: true,
						avatar_url: true,
						role: true
					}
				}
			}
		})

		// Update conversation's last message
		await this.prisma.conversation.update({
			where: { id: conversationId },
			data: {
				last_message: content.trim(),
				last_message_at: new Date()
			}
		})

		return message
	}

	// Mark messages as read
	async markConversationAsRead(conversationId: string, userId: string) {
		// Verify user is participant
		await this.getConversation(conversationId, userId)

		await this.prisma.message.updateMany({
			where: {
				conversation_id: conversationId,
				sender_id: { not: userId },
				is_read: false
			},
			data: { is_read: true }
		})
	}

	// Get unread message count for user
	async getUnreadCount(userId: string) {
		const user = await this.prisma.user.findUnique({ where: { id: userId } })
		if (!user) throw new NotFoundException('User not found')

		const where: any = {}
		if (user.role === Role.CUSTOMER) {
			where.customer_id = userId
		} else if (user.role === Role.SELLER) {
			where.OR = [{ seller_id: userId }, { customer_id: userId }]
		} else if (user.role === Role.ADMIN) {
			where.OR = [{ admin_id: userId }, { customer_id: userId }]
		}

		const count = await this.prisma.message.count({
			where: {
				conversation: where,
				sender_id: { not: userId },
				is_read: false
			}
		})

		return { unread_count: count }
	}

	// Delete conversation
	async deleteConversation(conversationId: string, userId: string) {
		// Verify user is participant
		await this.getConversation(conversationId, userId)

		const deletedConversation = await this.prisma.conversation.delete({
			where: { id: conversationId }
		})

		if (!deletedConversation) {
			throw new BadRequestException('Failed to delete conversation')
		}
	}

	// Helper method for gateway to get conversation without auth check
	async getConversationForGateway(conversationId: string) {
		const conversation = await this.prisma.conversation.findUnique({
			where: { id: conversationId },
			select: {
				id: true,
				customer_id: true,
				seller_id: true,
				admin_id: true
			}
		})

		if (!conversation) throw new NotFoundException('Conversation not found')
		return conversation
	}

	// Helper method for gateway to get user conversations without pagination
	async getUserConversationsForGateway(userId: string) {
		const user = await this.prisma.user.findUnique({ where: { id: userId } })
		if (!user) return []

		const where: any = {}
		if (user.role === Role.CUSTOMER) {
			where.customer_id = userId
		} else if (user.role === Role.SELLER) {
			where.OR = [{ seller_id: userId }, { customer_id: userId }]
		} else if (user.role === Role.ADMIN) {
			where.OR = [{ admin_id: userId }, { customer_id: userId }]
		}

		return this.prisma.conversation.findMany({
			where,
			select: { id: true }
		})
	}
}
