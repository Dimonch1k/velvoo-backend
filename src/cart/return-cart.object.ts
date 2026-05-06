import { Prisma } from 'prisma/generated/prisma'

export const returnCartObject: Prisma.CartSelect = {
	id: true,
	items: {
		select: {
			id: true,
			quantity: true,

			product: {
				select: {
					id: true,
					title: true,
					description: true,
					price: true,
					discounted_price: true,
					quantity: true,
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
	}
}
