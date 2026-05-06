import { Prisma } from 'prisma/generated/prisma'

export const returnCategoryObject: Prisma.CategorySelect = {
	id: true,
	created_at: true,
	updated_at: true,
	name: true,
	slug: true,
	parent_id: true,
	parent: {
		select: {
			id: true,
			name: true,
			slug: true
		}
	},
	children: {
		select: {
			id: true,
			name: true,
			slug: true
		}
	}
}
