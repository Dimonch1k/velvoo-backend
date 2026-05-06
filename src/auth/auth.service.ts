import { createHash, randomBytes } from 'crypto'
import {
	BadRequestException,
	Injectable,
	UnauthorizedException
} from '@nestjs/common'
import { ConfigService } from '@nestjs/config'
import { JwtService } from '@nestjs/jwt'
import { hash, verify } from 'argon2'
import { Response } from 'express'

import { Role, User } from 'prisma/generated/prisma'

import { EmailService } from 'src/email/email.service'
import { PrismaService } from 'src/prisma.service'
import { returnUserObject } from 'src/user/return-user.object'
import { UserService } from 'src/user/user.service'

import { ForgotPasswordDto } from './dto/forgot-password.dto'
import { LoginDto } from './dto/login.dto'
import { RegisterDto } from './dto/register.dto'
import { ResetPasswordDto } from './dto/reset-password.dto'
import { SellerRegisterDto } from './dto/seller-register.dto'
import { Variable } from './enums/env.enum'

interface IJwtPayload {
	id: string
	role: string
}

@Injectable()
export class AuthService {
	constructor(
		private readonly userService: UserService,
		private readonly jwt: JwtService,
		private readonly configService: ConfigService,
		private readonly emailService: EmailService,
		private readonly prisma: PrismaService
	) {}

	async register(dto: RegisterDto) {
		const existingUser = await this.userService.getByEmail(dto.email)

		if (existingUser) {
			// Check if user is soft deleted - restore them
			if (existingUser.is_deleted) {
				const restoredUser = await this.userService.restoreUser(existingUser.id)
				// Update password for restored user
				const updatedUser = await this.prisma.user.update({
					where: { id: restoredUser.id },
					data: {
						password: await hash(dto.password),
						first_name: dto.first_name,
						last_name: dto.last_name
					},
					select: returnUserObject
				})
				const tokens = this.issueTokens(updatedUser.id, updatedUser.role)

				// Send welcome back email
				try {
					const name =
						`${updatedUser.first_name} ${updatedUser.last_name}` || 'User'
					await this.emailService.sendWelcomeEmail(updatedUser.email, name)
				} catch (error) {
					console.error('Failed to send welcome email:', error)
				}

				return {
					user: updatedUser,
					...tokens
				}
			}
			throw new BadRequestException('User already exists')
		}

		const { password_reset_token, password_reset_expires, ...user } =
			await this.userService.create(dto)
		const tokens = this.issueTokens(user.id, user.role)

		// Send welcome email
		try {
			const name = `${user.first_name} ${user.last_name}` || 'User'
			await this.emailService.sendWelcomeEmail(user.email, name)
		} catch (error) {
			console.error('Failed to send welcome email:', error)
		}

		return {
			user,
			...tokens
		}
	}

	async registerSeller(dto: SellerRegisterDto) {
		const existingUser = await this.userService.getByEmail(dto.email)

		if (existingUser) {
			if (existingUser.is_deleted) {
				const restoredUser = await this.userService.restoreUser(existingUser.id)

				const updatedUser = await this.prisma.$transaction(async tx => {
					const user = await tx.user.update({
						where: { id: restoredUser.id },
						data: {
							password: await hash(dto.password),
							first_name: dto.first_name,
							last_name: dto.last_name,
							role: Role.SELLER
						},
						select: returnUserObject
					})

					await tx.sellerProfile.upsert({
						where: { user_id: restoredUser.id },
						create: {
							user_id: restoredUser.id,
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

					return user
				})

				const tokens = this.issueTokens(updatedUser.id, updatedUser.role)

				try {
					const name =
						`${updatedUser.first_name} ${updatedUser.last_name}` || 'User'
					await this.emailService.sendWelcomeEmail(updatedUser.email, name)
				} catch (error) {
					console.error('Failed to send welcome email:', error)
				}

				return {
					user: updatedUser,
					...tokens
				}
			}

			throw new BadRequestException('User already exists')
		}

		const createdUser = await this.prisma.$transaction(async tx => {
			const user = await tx.user.create({
				data: {
					first_name: dto.first_name,
					last_name: dto.last_name,
					email: dto.email,
					password: await hash(dto.password),
					role: Role.SELLER
				},
				select: returnUserObject
			})

			await tx.sellerProfile.create({
				data: {
					user_id: user.id,
					store_name: dto.store_name,
					company_name: dto.company_name,
					website_url: dto.no_website ? null : dto.website_url,
					no_website: !!dto.no_website,
					phone_number: dto.phone_number
				}
			})

			return user
		})

		const tokens = this.issueTokens(createdUser.id, createdUser.role)

		try {
			const name =
				`${createdUser.first_name} ${createdUser.last_name}` || 'User'
			await this.emailService.sendWelcomeEmail(createdUser.email, name)
		} catch (error) {
			console.error('Failed to send welcome email:', error)
		}

		return {
			user: createdUser,
			...tokens
		}
	}

	async login(dto: LoginDto) {
		const {
			created_at,
			updated_at,
			password_reset_token,
			password_reset_expires,
			...user
		} = await this.validateUser(dto)
		const tokens = this.issueTokens(user.id, user.role)

		return {
			user,
			...tokens
		}
	}

	async getNewTokens(refresh_token: string) {
		const result = await this.jwt.verifyAsync<IJwtPayload>(refresh_token)

		if (!result) throw new UnauthorizedException('Invalid refresh token')

		const user = await this.userService.getById(result.id)

		if (!user) throw new UnauthorizedException('Invalid refresh token')

		const tokens = this.issueTokens(user.id, user.role)
		const { password, ...userWithoutPassword } = user

		return {
			user: userWithoutPassword,
			...tokens
		}
	}

	// Helper method to create short hashed UID (8 characters)
	private createHashedUid(userId: string): string {
		const secret = this.configService.getOrThrow(Variable.ACCESS_TOKEN_SECRET)
		return createHash('sha256')
			.update(`${userId}:${secret}`)
			.digest('hex')
			.substring(0, 8)
	}

	// Helper method to verify hashed UID
	private verifyHashedUid(userId: string, hashedUid: string): boolean {
		const expectedHash = this.createHashedUid(userId)
		return expectedHash === hashedUid
	}

	async forgotPassword(dto: ForgotPasswordDto) {
		const user = await this.userService.getByEmail(dto.email)

		if (!user) {
			// Don't reveal if user exists or not for security
			return {
				message:
					'If an account exists, an email will be sent to the address provided'
			}
		}

		// Generate reset token (32 bytes = 64 hex characters)
		const resetToken = randomBytes(32).toString('hex')
		const hashedToken = await hash(resetToken)

		// Create short hashed UID (8 characters)
		const hashedUid = this.createHashedUid(user.id)

		// Token expires in 1 hour
		const expiresAt = new Date()
		expiresAt.setHours(expiresAt.getHours() + 1)

		// Save token to database
		await this.prisma.user.update({
			where: { id: user.id },
			data: {
				password_reset_token: hashedToken,
				password_reset_expires: expiresAt
			}
		})

		// Send email with hashed uid and token
		try {
			await this.emailService.sendPasswordResetEmail(
				user.email,
				hashedUid,
				resetToken
			)
		} catch (error) {
			console.error('Failed to send password reset email:', error)
			throw new BadRequestException('Failed to send email')
		}

		return {
			message:
				'If an account exists, an email will be sent to the address provided'
		}
	}

	async resetPassword(dto: ResetPasswordDto) {
		// Validate passwords match
		if (dto.password !== dto.confirm_password) {
			throw new BadRequestException('Passwords do not match')
		}

		// Find all users with active reset tokens
		const usersWithResetTokens = await this.prisma.user.findMany({
			where: {
				password_reset_token: { not: null },
				password_reset_expires: { gte: new Date() }
			}
		})

		if (usersWithResetTokens.length === 0) {
			throw new BadRequestException('Invalid or expired password reset link')
		}

		// Find the user whose UID matches the hashed UID
		let matchedUser: User | null = null
		for (const user of usersWithResetTokens) {
			if (this.verifyHashedUid(user.id, dto.uid)) {
				matchedUser = user
				break
			}
		}

		if (!matchedUser) {
			throw new BadRequestException('Invalid password reset link')
		}

		// Verify the reset token
		const isValidToken = await verify(
			matchedUser.password_reset_token!,
			dto.token
		)

		if (!isValidToken) {
			throw new BadRequestException('Invalid password reset link')
		}

		// Hash new password
		const hashedPassword = await hash(dto.password)

		// Update password, clear reset token, and immediately create a fresh session
		const updatedUser = await this.prisma.user.update({
			where: { id: matchedUser.id },
			data: {
				password: hashedPassword,
				password_reset_token: null,
				password_reset_expires: null
			},
			select: returnUserObject
		})

		const tokens = this.issueTokens(updatedUser.id, updatedUser.role)

		return {
			message: 'Password successfully changed',
			user: updatedUser,
			...tokens
		}
	}

	public issueTokens(user_id: string, role: string) {
		const payload: IJwtPayload = {
			id: user_id,
			role: role
		}

		const access_token = this.jwt.sign(payload, {
			expiresIn: this.configService.getOrThrow(
				Variable.ACCESS_TOKEN_EXPIRATION_TIME
			)
		})

		const refresh_token = this.jwt.sign(payload, {
			expiresIn: this.configService.getOrThrow(
				Variable.REFRESH_TOKEN_EXPIRATION_TIME
			)
		})

		return { access_token, refresh_token }
	}

	private async validateUser(dto: LoginDto) {
		const user = await this.userService.getByEmail(dto.email)

		if (!user) {
			throw new BadRequestException('Invalid email or password')
		}

		// Check if user is soft deleted
		if (user.is_deleted) {
			throw new BadRequestException(
				'Account has been deleted. Please contact support to restore your account.'
			)
		}

		// Check if user has password (non-Google users must have password)
		if (!user.password) {
			throw new BadRequestException(
				'Please use Google sign-in for this account'
			)
		}

		const isValid = await verify(user.password, dto.password)

		if (!isValid) {
			throw new BadRequestException('Invalid email or password')
		}

		const { password, ...userWithoutPassword } = user
		return userWithoutPassword
	}

	addRefreshTokenToResponse(res: Response, refresh_token: string) {
		const expiresInSeconds = Number(
			this.configService.getOrThrow(Variable.REFRESH_TOKEN_EXPIRATION)
		)

		const expiresAt = new Date()
		expiresAt.setSeconds(expiresAt.getSeconds() + expiresInSeconds)

		console.log('Expires in: ', expiresAt)

		const isProduction =
			this.configService.get(Variable.NODE_ENV) === Variable.PRODUCTION

		res.cookie(
			this.configService.getOrThrow(Variable.REFRESH_TOKEN_NAME),
			refresh_token,
			{
				httpOnly: true,
				secure: isProduction,
				sameSite: isProduction ? 'none' : 'lax',
				path: '/',
				expires: expiresAt
			}
		)
	}

	removeRefreshTokenFromResponse(res: Response) {
		const isProduction =
			this.configService.get(Variable.NODE_ENV) === Variable.PRODUCTION

		res.cookie(this.configService.getOrThrow(Variable.REFRESH_TOKEN_NAME), '', {
			httpOnly: true,
			secure: isProduction,
			sameSite: isProduction ? 'none' : 'lax',
			expires: new Date(0),
			path: '/'
		})
	}
}
