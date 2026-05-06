import {
	Body,
	Controller,
	Get,
	HttpCode,
	Post,
	Req,
	Res,
	UnauthorizedException,
	UseGuards,
	UsePipes,
	ValidationPipe
} from '@nestjs/common'
import { ConfigService } from '@nestjs/config'
import type { Request, Response } from 'express'

import { AuthService } from './auth.service'
import { Auth } from './decorators/auth.decorator'
import { ForgotPasswordDto } from './dto/forgot-password.dto'
import { LoginDto } from './dto/login.dto'
import { RegisterDto } from './dto/register.dto'
import { ResetPasswordDto } from './dto/reset-password.dto'
import { SellerRegisterDto } from './dto/seller-register.dto'
import { Variable } from './enums/env.enum'
import { GoogleAuthGuard } from './guards/google-auth.guard'

@Controller('auth')
export class AuthController {
	constructor(
		private readonly authService: AuthService,
		private readonly configService: ConfigService
	) {}

	@HttpCode(200)
	@Post('register')
	@UsePipes(new ValidationPipe({ whitelist: true, transform: true }))
	async register(
		@Res({ passthrough: true }) res: Response,
		@Body() dto: RegisterDto
	) {
		const { refresh_token, ...response } = await this.authService.register(dto)
		this.authService.addRefreshTokenToResponse(res, refresh_token)
		return response
	}

	@HttpCode(200)
	@Post('seller-register')
	@UsePipes(new ValidationPipe({ whitelist: true, transform: true }))
	async sellerRegister(
		@Res({ passthrough: true }) res: Response,
		@Body() dto: SellerRegisterDto
	) {
		const { refresh_token, ...response } =
			await this.authService.registerSeller(dto)
		this.authService.addRefreshTokenToResponse(res, refresh_token)
		return response
	}

	@UsePipes(new ValidationPipe({ whitelist: true, transform: true }))
	@HttpCode(200)
	@Post('login')
	async login(
		@Res({ passthrough: true }) res: Response,
		@Body() dto: LoginDto
	) {
		const { refresh_token, ...response } = await this.authService.login(dto)
		this.authService.addRefreshTokenToResponse(res, refresh_token)
		return response
	}

	@HttpCode(200)
	@Post('login/access-token')
	async getNewTokens(
		@Req() req: Request,
		@Res({ passthrough: true }) res: Response
	) {
		const refreshTokenFromCookies =
			req.cookies[this.configService.getOrThrow(Variable.REFRESH_TOKEN_NAME)]

		if (!refreshTokenFromCookies) {
			this.authService.removeRefreshTokenFromResponse(res)
			throw new UnauthorizedException('Refresh token not passed')
		}

		const { refresh_token, ...response } = await this.authService.getNewTokens(
			refreshTokenFromCookies
		)

		this.authService.addRefreshTokenToResponse(res, refresh_token)
		return response
	}

	@Auth()
	@HttpCode(200)
	@Post('logout')
	async logout(@Res({ passthrough: true }) res: Response) {
		this.authService.removeRefreshTokenFromResponse(res)
		return { message: 'Successfully logged out' }
	}

	@UsePipes(new ValidationPipe({ whitelist: true, transform: true }))
	@HttpCode(200)
	@Post('forgot-password')
	async forgotPassword(@Body() dto: ForgotPasswordDto) {
		return this.authService.forgotPassword(dto)
	}

	@UsePipes(new ValidationPipe({ whitelist: true, transform: true }))
	@HttpCode(200)
	@Post('reset-password')
	async resetPassword(
		@Res({ passthrough: true }) res: Response,
		@Body() dto: ResetPasswordDto
	) {
		const { refresh_token, ...response } =
			await this.authService.resetPassword(dto)
		this.authService.addRefreshTokenToResponse(res, refresh_token)
		return response
	}

	@Get('google')
	@UseGuards(GoogleAuthGuard)
	async googleAuth() {
		// Initiates Google OAuth flow
	}

	@Get('google/callback')
	@UseGuards(GoogleAuthGuard)
	async googleAuthCallback(
		@Req() req: Request,
		@Res({ passthrough: true }) res: Response
	) {
		const user = req.user as any
		const tokens = this.authService.issueTokens(user.id, user.role)
		this.authService.addRefreshTokenToResponse(res, tokens.refresh_token)

		// Redirect to frontend with success
		const frontendUrl =
			this.configService.get(Variable.FRONTEND_URL) || 'http://localhost:3000'
		res.redirect(`${frontendUrl}/auth/success?token=${tokens.access_token}`)
	}
}
