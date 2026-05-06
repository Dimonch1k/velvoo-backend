import { Prisma } from 'prisma/generated/prisma'

export const returnOrderObject: Prisma.OrderSelect = {
	id: true,
	created_at: true,
	updated_at: true,

	total_amount: true,
	status: true,
	seller_id: true,

	delivery_provider: true,
	delivery_city: true,
	delivery_postal_code: true,
	delivery_post_office_number: true,

	recipient_first_name: true,
	recipient_last_name: true,
	recipient_phone: true,

	payment_method: true,
	user: {
		select: {
			id: true,
			first_name: true,
			last_name: true,
			email: true,
			phone_number: true
		}
	},
	items: {
		select: {
			id: true,
			quantity: true,
			price: true,
			product: {
				select: {
					id: true,
					title: true,
					price: true,
					images: {
						select: {
							id: true,
							url: true,
							order: true
						},
						orderBy: { order: 'asc' },
						take: 1
					},

					seller: {
						select: {
							id: true,
							first_name: true,
							last_name: true,
							email: true
						}
					}
				}
			}
		}
	},
	payment: {
		select: {
			id: true,
			provider: true,
			amount: true,
			status: true,
			created_at: true
		}
	}
}
