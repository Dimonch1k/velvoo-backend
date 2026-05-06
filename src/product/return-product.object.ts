import { Prisma } from 'prisma/generated/prisma'

export const returnProductObject: Prisma.ProductSelect = {
	id: true,
	created_at: true,
	updated_at: true,

	title: true,
	slug: true,
	description: true,
	price: true,
	discounted_price: true,
	quantity: true,
	rating: true,
	is_available: true,

	images: {
		select: {
			id: true,
			url: true,
			order: true
		},
		orderBy: {
			order: 'asc'
		}
	},
	specifications: {
		select: {
			id: true,
			key: true,
			value: true,
			order: true
		},
		orderBy: {
			order: 'asc'
		}
	},
	_count: {
		select: {
			comments: true
		}
	},

	seller: {
		select: {
			id: true,
			first_name: true,
			last_name: true,
			email: true
		}
	},
	category: {
		select: {
			id: true,
			name: true,
			slug: true,
			parent: {
				select: {
					id: true,
					name: true,
					slug: true
				}
			}
		}
	}
}
