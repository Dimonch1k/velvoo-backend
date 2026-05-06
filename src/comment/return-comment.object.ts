import { Prisma } from 'prisma/generated/prisma'

export const returnCommentObject: Prisma.CommentSelect = {
	id: true,
	created_at: true,
	updated_at: true,

	content: true,
	rating: true,
	user_id: true,
	product_id: true,
	parent_id: true,

	images: {
		select: {
			id: true,
			url: true,
			created_at: true
		},
		orderBy: { created_at: 'asc' }
	},
	// Reactions are used for like/dislike counts on frontend
	reactions: {
		select: {
			id: true,
			type: true,
			user_id: true
		}
	},
	// One-level replies (thread)
	replies: {
		select: {
			id: true,
			created_at: true,
			updated_at: true,
			content: true,
			rating: true,
			user_id: true,
			product_id: true,
			parent_id: true,
			images: {
				select: {
					id: true,
					url: true,
					created_at: true
				},
				orderBy: { created_at: 'asc' }
			},
			reactions: {
				select: {
					id: true,
					type: true,
					user_id: true
				}
			},
			user: {
				select: {
					id: true,
					first_name: true,
					last_name: true,
					avatar_url: true,
					role: true
				}
			}
		},
		orderBy: { created_at: 'asc' }
	},

	user: {
		select: {
			id: true,
			first_name: true,
			last_name: true,
			avatar_url: true,
			role: true
		}
	}
}
