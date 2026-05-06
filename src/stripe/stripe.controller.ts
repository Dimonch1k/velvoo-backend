import {
	Body,
	Controller,
	Headers,
	HttpCode,
	Post,
	Req,
	UsePipes,
	ValidationPipe
} from '@nestjs/common'
import { Request } from 'express'

import { Role } from 'prisma/generated/prisma'

import { Auth } from 'src/auth/decorators/auth.decorator'
import { Roles } from 'src/auth/decorators/roles.decorator'
import { CurrentUser } from 'src/auth/decorators/user.decorator'

import { CreateCheckoutSessionDto } from './dto/create-checkout-session.dto'
import { StripeService } from './stripe.service'

@Controller('stripe')
export class StripeController {
	constructor(private readonly stripeService: StripeService) {}

	@Auth()
	@Roles(Role.CUSTOMER)
	@UsePipes(new ValidationPipe({ whitelist: true, transform: true }))
	@HttpCode(200)
	@Post('checkout-session')
	async createCheckoutSession(
		@CurrentUser('id') user_id: string,
		@Body() dto: CreateCheckoutSessionDto
	) {
		return await this.stripeService.createCheckoutSession(
			dto.order_ids,
			user_id
		)
	}

	// Stripe webhooks must NOT be behind auth
	@HttpCode(200)
	@Post('webhook')
	async webhook(
		@Headers('stripe-signature') signature: string,
		@Req() req: Request
	) {
		const payload = (req as any).rawBody as Buffer
		return await this.stripeService.handleWebhook(signature, payload)
	}
}
