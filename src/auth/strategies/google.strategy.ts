import { Injectable } from '@nestjs/common'
import { ConfigService } from '@nestjs/config'
import { PassportStrategy } from '@nestjs/passport'
import { Profile, Strategy } from 'passport-google-oauth20'

import { UserService } from 'src/user/user.service'

import { Variable } from '../enums/env.enum'

@Injectable()
export class GoogleStrategy extends PassportStrategy(Strategy, 'google') {
	constructor(
		private readonly configService: ConfigService,
		private readonly userService: UserService
	) {
		super({
			clientID: configService.getOrThrow(Variable.GOOGLE_CLIENT_ID),
			clientSecret: configService.getOrThrow(Variable.GOOGLE_CLIENT_SECRET),
			callbackURL: configService.getOrThrow(Variable.GOOGLE_CALLBACK_URL),
			scope: ['email', 'profile']
		})
	}

	async validate(
		accessToken: string,
		refreshToken: string,
		profile: Profile,
		done: (err: any, user: any) => void
	) {
		try {
			const { id, emails, name } = profile

			const email = emails?.[0]?.value
			if (!email) {
				return done(new Error('No email found in Google profile'), null)
			}

			// Check if user already exists with this Google ID
			let user = await this.userService.getByGoogleId(id)

			if (!user) {
				// Check if user exists with this email (for account linking or restoration)
				user = await this.userService.getByEmail(email)

				if (user) {
					// Check if user is soft deleted - restore them
					if (user.is_deleted) {
						user = await this.userService.restoreUser(user.id)
						// Link Google account to restored user
						user = await this.userService.updateGoogleId(user.id, id)
					} else {
						// Link Google account to existing user
						user = await this.userService.updateGoogleId(user.id, id)
					}
				} else {
					// Create new user from Google profile
					user = await this.userService.createWithGoogle({
						email,
						first_name: name?.givenName || '',
						last_name: name?.familyName || '',
						google_id: id
					})
				}
			} else {
				// Check if existing Google user is soft deleted - restore them
				if (user.is_deleted) {
					user = await this.userService.restoreUser(user.id)
				}
			}

			// Remove password from user object
			const { password, ...userWithoutPassword } = user

			return done(null, userWithoutPassword)
		} catch (error) {
			return done(error, null)
		}
	}
}
