import {
	BadRequestException,
	Injectable,
	Logger,
	NotFoundException
} from '@nestjs/common'
import { hash, verify } from 'argon2'

import { Prisma, Role } from 'prisma/generated/prisma'

import { RegisterDto } from 'src/auth/dto/register.dto'
import { PaginationService } from 'src/pagination/pagination.service'
import { PrismaService } from 'src/prisma.service'
import { S3Service } from 'src/s3/s3.service'

import { ChangePasswordDto } from './dto/change-password.dto'
import { CreateUserDto } from './dto/create-user.dto'
import { GetAllSellerCustomerDto } from './dto/get-all-seller-customer.dto'
import { GetAllUserDto } from './dto/get-all-user.dto'
import { UpdateSellerProfileDto } from './dto/update-seller-profile.dto'
import { UpdateUserInfoDto } from './dto/update-user-info.dto'
import { UpdateUserDto } from './dto/update-user.dto'
import { returnUserObject } from './return-user.object'

@Injectable()
export class UserService {
	private readonly logger = new Logger(UserService.name)

	constructor(
		private prisma: PrismaService,
		private paginationService: PaginationService,
		private s3Service: S3Service
	) {}

	async getById(id: string) {
		const user = await this.prisma.user.findUnique({
			where: { id },
			select: returnUserObject
		})

		if (!user) {
			throw new NotFoundException('User not found')
		}

		return user
	}

	async getByEmail(email: string) {
		return this.prisma.user.findUnique({
			where: { email }
		})
	}

	async getProfile(id: string) {
		return this.getById(id)
	}

	async getPublicSellerById(id: string) {
		return this.prisma.user.findFirst({
			where: {
				id,
				role: Role.SELLER,
				is_deleted: false
			},
			select: {
				id: true,
				first_name: true,
				last_name: true
			}
		})
	}

	async getAllPublicSellers(search?: string) {
		return this.prisma.user.findMany({
			where: {
				role: Role.SELLER,
				is_deleted: false,
				...(search
					? {
							OR: [
								{ first_name: { contains: search, mode: 'insensitive' } },
								{ last_name: { contains: search, mode: 'insensitive' } }
							]
						}
					: {})
			},
			select: {
				id: true,
				first_name: true,
				last_name: true
			},
			orderBy: [{ first_name: 'asc' }, { last_name: 'asc' }]
		})
	}

	async getSellerProfile(user_id: string) {
		const sellerProfile = await this.prisma.sellerProfile.findUnique({
			where: { user_id }
		})

		return sellerProfile
	}

	async updateSellerProfile(user_id: string, dto: UpdateSellerProfileDto) {
		const sellerProfile = await this.prisma.sellerProfile.upsert({
			where: { user_id },
			create: {
				user_id,
				store_name: dto.store_name,
				company_name: dto.company_name,
				website_url: dto.no_website ? null : dto.website_url,
				no_website: !!dto.no_website,
				phone_number: dto.phone_number
			},
			update: {
				store_name: dto.store_name,
				company_name: dto.company_name,
				website_url: dto.no_website ? null : dto.website_url,
				no_website: !!dto.no_website,
				phone_number: dto.phone_number
			}
		})

		return sellerProfile
	}

	async create(dto: RegisterDto) {
		// Basic validation
		if (!dto.first_name || !dto.last_name || !dto.email || !dto.password) {
			throw new BadRequestException(
				'First name, last name, email, and password are required'
			)
		}

		const user = {
			...dto,
			password: await hash(dto.password)
		}

		const createdUser = await this.prisma.user.create({
			data: user,
			select: returnUserObject
		})

		if (!createdUser) {
			throw new BadRequestException('Failed to create user')
		}

		return createdUser
	}

	async updateProfileInfo(id: string, dto: UpdateUserInfoDto) {
		const user = await this.prisma.user.findUnique({ where: { id } })
		if (!user) throw new NotFoundException('User not found')

		// Basic validation
		if (!dto.first_name || !dto.last_name) {
			throw new BadRequestException('First name and last name are required')
		}

		// For Google users, don't allow email changes and skip password verification
		if (user.google_id) {
			// Google users can only update name fields
			if (dto.email && dto.email !== user.email) {
				throw new BadRequestException(
					'Email cannot be changed for Google accounts'
				)
			}
		} else {
			// For regular users, verify current password
			if (!dto.current_password) {
				throw new BadRequestException('Current password is required')
			}
			const isValid = await verify(user.password!, dto.current_password)
			if (!isValid) throw new BadRequestException('Invalid password')

			// Check email uniqueness for regular users
			if (dto.email && dto.email !== user.email) {
				const exists = await this.getByEmail(dto.email)
				if (exists) throw new BadRequestException('Email is already in use')
			}
		}

		// Prepare update data
		const updateData: any = {
			first_name: dto.first_name,
			last_name: dto.last_name
		}

		// Only update email for non-Google users
		if (!user.google_id && dto.email) {
			updateData.email = dto.email
		}

		return this.prisma.user.update({
			where: { id },
			data: updateData,
			select: returnUserObject
		})
	}

	async changePassword(id: string, dto: ChangePasswordDto) {
		const user = await this.prisma.user.findUnique({ where: { id } })
		if (!user) throw new NotFoundException('User not found')

		const isValid = user.password
			? await verify(user.password, dto.current_password)
			: false
		if (!isValid) throw new BadRequestException('Invalid current password')

		if (dto.new_password !== dto.confirm_new_password) {
			throw new BadRequestException('Passwords do not match')
		}

		return this.prisma.user.update({
			where: { id },
			data: {
				password: await hash(dto.new_password)
			}
		})
	}

	async deleteAccount(user_id: string) {
		const user = await this.prisma.user.findUnique({ where: { id: user_id } })

		if (!user) {
			throw new NotFoundException('User not found')
		}

		// Soft delete the user
		const deletedUser = await this.prisma.user.update({
			where: { id: user_id },
			data: {
				is_deleted: true,
				deleted_at: new Date()
			}
		})

		// If user is a seller, mark all products as unavailable
		if (user.role === Role.SELLER) {
			await this.prisma.product.updateMany({
				where: { seller_id: user_id },
				data: {
					is_available: false
				}
			})
		}

		if (!deletedUser) {
			throw new BadRequestException('Failed to delete user')
		}
	}

	// Admin methods
	async createUser(dto: CreateUserDto) {
		// Basic validation
		if (
			!dto.first_name ||
			!dto.last_name ||
			!dto.email ||
			!dto.password ||
			!dto.role
		) {
			throw new BadRequestException(
				'First name, last name, email, password, and role are required'
			)
		}

		const user = {
			...dto,
			password: await hash(dto.password)
		}

		const createdUser = await this.prisma.user.create({
			data: user,
			select: returnUserObject
		})

		if (!createdUser) {
			throw new BadRequestException('Failed to create user')
		}

		return createdUser
	}

	async updateUser(user_id: string, dto: UpdateUserDto) {
		const user = {
			...dto,
			password: dto.password ? await hash(dto.password) : undefined
		}

		const updatedUser = await this.prisma.user.update({
			where: { id: user_id },
			data: user,
			select: returnUserObject
		})

		if (!updatedUser) {
			throw new BadRequestException('Failed to update user')
		}
	}

	async getAllUsers(paginationDto: GetAllUserDto) {
		const { skip, take, page, limit } = this.paginationService.getPagination(
			paginationDto,
			20
		)

		const where: Prisma.UserWhereInput = {
			role: paginationDto.role,
			is_deleted: false // Exclude deleted users
		}

		if (paginationDto.search) {
			where.OR = [
				{
					first_name: {
						contains: paginationDto.search,
						mode: 'insensitive' as const
					}
				},
				{
					last_name: {
						contains: paginationDto.search,
						mode: 'insensitive' as const
					}
				},
				{
					email: {
						contains: paginationDto.search,
						mode: 'insensitive' as const
					}
				}
			]
		}

		const [users, total] = await this.prisma.$transaction([
			this.prisma.user.findMany({
				where,
				skip,
				take,
				orderBy: { created_at: 'desc' },
				select: returnUserObject
			}),
			this.prisma.user.count({ where })
		])

		return this.paginationService.createPaginatedResponse(
			users,
			page,
			limit,
			total
		)
	}

	async getAllSellerCustomers(
		seller_id: string,
		paginationDto: GetAllSellerCustomerDto
	) {
		const { skip, take, page, limit } = this.paginationService.getPagination(
			paginationDto,
			20
		)

		const searchFilter: Prisma.UserWhereInput = paginationDto.search
			? {
					OR: [
						{
							first_name: {
								contains: paginationDto.search,
								mode: 'insensitive'
							}
						},
						{
							last_name: {
								contains: paginationDto.search,
								mode: 'insensitive'
							}
						},
						{ email: { contains: paginationDto.search, mode: 'insensitive' } }
					]
				}
			: {}

		const where: Prisma.UserWhereInput = {
			role: Role.CUSTOMER,
			...searchFilter,
			orders: {
				some: {
					items: {
						some: {
							product: {
								seller_id
							}
						}
					}
				}
			}
		}

		const [users, total] = await this.prisma.$transaction([
			this.prisma.user.findMany({
				where,
				skip,
				take,
				orderBy: { created_at: 'desc' },
				select: returnUserObject
			}),
			this.prisma.user.count({ where })
		])

		return this.paginationService.createPaginatedResponse(
			users,
			page,
			limit,
			total
		)
	}

	async updateUserRole(user_id: string, role: Role) {
		const user = await this.prisma.user.findUnique({ where: { id: user_id } })

		if (!user) {
			throw new NotFoundException('User not found')
		}

		const updatedUser = await this.prisma.user.update({
			where: { id: user_id },
			data: { role },
			select: returnUserObject
		})

		return updatedUser
	}

	async setProfileImage(userId: string, dto: { key?: string; url?: string }) {
		const currentUser = await this.prisma.user.findUnique({
			where: { id: userId },
			select: { avatar_url: true }
		})
		if (!currentUser) {
			throw new NotFoundException('User not found')
		}

		const nextUrl =
			dto.url || (dto.key ? this.s3Service.getPublicUrl(dto.key) : '')
		if (!nextUrl) {
			throw new BadRequestException('url or key is required')
		}

		const nextKey = dto.key || this.s3Service.extractKeyFromUrl(nextUrl)
		if (!nextKey || !nextKey.startsWith('profiles/')) {
			throw new BadRequestException('Invalid profile image key')
		}

		if (
			currentUser.avatar_url &&
			currentUser.avatar_url.startsWith('https://')
		) {
			try {
				const oldKey = this.s3Service.extractKeyFromUrl(currentUser.avatar_url)
				if (oldKey && oldKey.startsWith('profiles/')) {
					await this.s3Service.deleteFile(oldKey)
					this.logger.log(`Deleted old profile image: ${oldKey}`)
				}
			} catch (error) {
				this.logger.error(
					`Failed to delete old profile image: ${error.message}`
				)
			}
		}

		const updatedUser = await this.prisma.user.update({
			where: { id: userId },
			data: { avatar_url: nextUrl },
			select: returnUserObject
		})

		this.logger.log(`Updated profile image for user ${userId}: ${nextUrl}`)
		return updatedUser
	}

	async deleteUser(user_id: string) {
		const user = await this.prisma.user.findUnique({
			where: { id: user_id }
		})

		if (!user) {
			throw new NotFoundException('User not found')
		}

		// Soft delete the user
		const deletedUser = await this.prisma.user.update({
			where: { id: user_id },
			data: {
				is_deleted: true,
				deleted_at: new Date()
			}
		})

		// If user is a seller, mark all products as unavailable
		if (user.role === Role.SELLER) {
			await this.prisma.product.updateMany({
				where: { seller_id: user_id },
				data: {
					is_available: false
				}
			})
		}

		return deletedUser
	}

	async softDeleteUser(user_id: string) {
		return this.deleteUser(user_id)
	}

	async restoreUser(user_id: string) {
		const user = await this.prisma.user.findUnique({ where: { id: user_id } })

		if (!user) {
			throw new NotFoundException('User not found')
		}

		if (!user.is_deleted) {
			throw new BadRequestException('User is not deleted')
		}

		// Restore the user
		const restoredUser = await this.prisma.user.update({
			where: { id: user_id },
			data: {
				is_deleted: false,
				deleted_at: null
			}
		})

		// If user is a seller, restore all products
		if (user.role === Role.SELLER) {
			await this.prisma.product.updateMany({
				where: { seller_id: user_id },
				data: {
					is_available: true
				}
			})
		}

		return restoredUser
	}

	async getByGoogleId(googleId: string) {
		return this.prisma.user.findUnique({
			where: { google_id: googleId }
		})
	}

	async updateGoogleId(userId: string, googleId: string) {
		return this.prisma.user.update({
			where: { id: userId },
			data: { google_id: googleId }
		})
	}

	async createWithGoogle(data: {
		email: string
		first_name: string
		last_name: string
		google_id: string
	}) {
		const user = await this.prisma.user.create({
			data: {
				email: data.email,
				first_name: data.first_name,
				last_name: data.last_name,
				google_id: data.google_id,
				role: Role.CUSTOMER
			}
		})

		return user
	}

	async uploadProfileImage(userId: string, file: Express.Multer.File) {
		if (!file) {
			throw new BadRequestException('No file provided')
		}

		// Get current user to delete old profile image if exists
		const currentUser = await this.prisma.user.findUnique({
			where: { id: userId },
			select: { avatar_url: true }
		})

		if (!currentUser) {
			throw new NotFoundException('User not found')
		}

		// Delete old profile image from S3 if it exists
		if (
			currentUser.avatar_url &&
			currentUser.avatar_url.startsWith('https://')
		) {
			try {
				const oldKey = this.s3Service.extractKeyFromUrl(currentUser.avatar_url)
				if (oldKey && oldKey.startsWith('profiles/')) {
					await this.s3Service.deleteFile(oldKey)
					this.logger.log(`Deleted old profile image: ${oldKey}`)
				}
			} catch (error) {
				this.logger.error(
					`Failed to delete old profile image: ${error.message}`
				)
				// Continue even if deletion fails
			}
		}

		// multer-s3 provides the file URL in the 'location' property
		// The file object structure from multer-s3 is different from regular multer
		const newAvatarUrl =
			(file as any).location || (file as any).key
				? `https://${this.s3Service.getBucketName()}.s3.amazonaws.com/${(file as any).key}`
				: ''

		if (!newAvatarUrl) {
			throw new BadRequestException('Failed to upload image to S3')
		}

		const updatedUser = await this.prisma.user.update({
			where: { id: userId },
			data: { avatar_url: newAvatarUrl },
			select: returnUserObject
		})

		this.logger.log(`Updated profile image for user ${userId}: ${newAvatarUrl}`)

		return updatedUser
	}

	async deleteProfileImage(userId: string) {
		const user = await this.prisma.user.findUnique({
			where: { id: userId },
			select: { avatar_url: true }
		})

		if (!user) {
			throw new NotFoundException('User not found')
		}

		// Delete profile image from S3 if it exists
		if (user.avatar_url && user.avatar_url.startsWith('https://')) {
			try {
				const key = this.s3Service.extractKeyFromUrl(user.avatar_url)
				if (key && key.startsWith('profiles/')) {
					await this.s3Service.deleteFile(key)
					this.logger.log(`Deleted profile image: ${key}`)
				}
			} catch (error) {
				this.logger.error(`Failed to delete profile image: ${error.message}`)
				// Continue even if deletion fails
			}
		}

		// Update user to remove avatar URL
		const updatedUser = await this.prisma.user.update({
			where: { id: userId },
			data: { avatar_url: null },
			select: returnUserObject
		})

		return updatedUser
	}
}
