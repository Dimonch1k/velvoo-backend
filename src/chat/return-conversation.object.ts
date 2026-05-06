import { Prisma } from 'prisma/generated/prisma'

export const returnConversationObject: Prisma.ConversationSelect = {
	id: true,
	created_at: true,
	updated_at: true,

	type: true,
	last_message: true,
	last_message_at: true,

	customer: {
		select: {
			id: true,
			first_name: true,
			last_name: true,
			avatar_url: true,
			role: true
		}
	},
	seller: {
		select: {
			id: true,
			first_name: true,
			last_name: true,
			avatar_url: true,
			role: true
		}
	},
	admin: {
		select: {
			id: true,
			first_name: true,
			last_name: true,
			avatar_url: true,
			role: true
		}
	},

	messages: {
		select: {
			id: true,
			created_at: true,
			updated_at: true,

			conversation_id: true,
			content: true,
			is_read: true,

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
	},
	_count: {
		select: {
			messages: true
		}
	}
}
