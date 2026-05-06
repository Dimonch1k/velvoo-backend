import { Prisma } from 'prisma/generated/prisma'

export const returnUserObject: Prisma.UserSelect = {
	id: true,
	created_at: true,
	updated_at: true,

	first_name: true,
	last_name: true,
	email: true,
	role: true,
	avatar_url: true,
	google_id: true,
	is_deleted: true,
	deleted_at: true
}
