import { Injectable, Logger } from '@nestjs/common'
import { ConfigService } from '@nestjs/config'
import { CreateEmailOptions, Resend } from 'resend'

import { Variable } from '../auth/enums/env.enum'

@Injectable()
export class EmailService {
	private readonly logger = new Logger(EmailService.name)
	private readonly resend: Resend

	constructor(private readonly configService: ConfigService) {
		this.resend = new Resend(
			this.configService.getOrThrow(Variable.RESEND_API_KEY)
		)

		this.logger.log('✅ Resend email service initialized')
	}

	async sendEmail(options: {
		to: string
		subject: string
		text?: string
		html?: string
	}) {
		if (!options.text && !options.html) {
			throw new Error('Either text or html must be provided')
		}

		const mailOptions: CreateEmailOptions = {
			from: `"Velvoo Marketplace" <${this.configService.getOrThrow(
				Variable.RESEND_FROM_EMAIL
			)}>`,
			to: options.to,
			subject: options.subject,
			html: options.html,
			text: options.text
		} as CreateEmailOptions

		const { data, error } = await this.resend.emails.send(mailOptions)
		if (error) {
			this.logger.error(`Error sending email via Resend: ${error.message}`)
			throw new Error(`Failed to send email: ${error.message}`)
		}

		this.logger.log(`Email sent via Resend: ${data?.id}`)
		return data
	}

	async sendWelcomeEmail(email: string, name: string) {
		const html = `
			<!DOCTYPE html>
			<html>
			<head>
				<style>
					body { font-family: Arial, sans-serif; line-height: 1.6; color: #333; }
					.container { max-width: 600px; margin: 0 auto; padding: 20px; }
					.header { background: #4F46E5; color: white; padding: 20px; text-align: center; }
					.content { padding: 20px; background: #f9f9f9; }
					.button { display: inline-block; padding: 10px 20px; background: #4F46E5; color: white; text-decoration: none; border-radius: 5px; }
				</style>
			</head>
			<body>
				<div class="container">
					<div class="header">
						<h1>Welcome to Velvoo!</h1>
					</div>
					<div class="content">
						<h2>Hi ${name}!</h2>
						<p>Thank you for registering at Velvoo Marketplace.</p>
						<p>We're excited to have you on board!</p>
						<p>Start exploring our products and enjoy shopping.</p>
						<a href="${this.configService.get(Variable.CLIENT_URL)}" class="button">Visit Store</a>
					</div>
				</div>
			</body>
			</html>
		`

		return this.sendEmail({
			to: email,
			subject: 'Welcome to Velvoo Marketplace!',
			html
		})
	}

	async sendOrderConfirmation(
		email: string,
		orderDetails: {
			orderId: string
			total: number
			items: any[]
		}
	) {
		const itemsHtml = orderDetails.items
			.map(
				item => `
			<tr>
				<td>${item.name}</td>
				<td>${item.quantity}</td>
				<td>$${item.price.toFixed(2)}</td>
			</tr>
		`
			)
			.join('')

		const html = `
			<!DOCTYPE html>
			<html>
			<head>
				<style>
					body { font-family: Arial, sans-serif; line-height: 1.6; color: #333; }
					.container { max-width: 600px; margin: 0 auto; padding: 20px; }
					.header { background: #4F46E5; color: white; padding: 20px; text-align: center; }
					.content { padding: 20px; background: #f9f9f9; }
					table { width: 100%; border-collapse: collapse; margin: 20px 0; }
					th, td { padding: 10px; text-align: left; border-bottom: 1px solid #ddd; }
					.total { font-size: 1.2em; font-weight: bold; }
				</style>
			</head>
			<body>
				<div class="container">
					<div class="header">
						<h1>Order Confirmation</h1>
					</div>
					<div class="content">
						<h2>Thank you for your order!</h2>
						<p>Order ID: <strong>${orderDetails.orderId}</strong></p>
						<table>
							<thead>
								<tr>
									<th>Product</th>
									<th>Quantity</th>
									<th>Price</th>
								</tr>
							</thead>
							<tbody>
								${itemsHtml}
							</tbody>
						</table>
						<p class="total">Total: $${orderDetails.total.toFixed(2)}</p>
						<p>We'll send you another email when your order ships.</p>
					</div>
				</div>
			</body>
			</html>
		`

		return this.sendEmail({
			to: email,
			subject: `Order Confirmation - ${orderDetails.orderId}`,
			html
		})
	}

	async sendPasswordResetEmail(email: string, uid: string, token: string) {
		const appUrl =
			this.configService.get(Variable.FRONTEND_URL) ||
			this.configService.get(Variable.CLIENT_URL) ||
			'http://localhost:3000'
		const resetUrl = new URL('/auth/reset-password', appUrl)
		resetUrl.searchParams.set('uid', uid)
		resetUrl.searchParams.set('token', token)

		const resetUrlString = resetUrl.toString()
		const resetUrlHref = resetUrlString.replace(/&/g, '&amp;')
		const year = new Date().getFullYear()
		const text = [
			'Velvoo password reset',
			'',
			'We received a request to reset the password for your Velvoo account.',
			`Reset your password: ${resetUrlString}`,
			'',
			'This secure link expires in 1 hour.',
			'If you did not request this change, you can safely ignore this email.'
		].join('\n')

		const html = `
			<!DOCTYPE html>
			<html lang="en">
			<head>
				<meta charset="UTF-8" />
				<meta name="viewport" content="width=device-width, initial-scale=1.0" />
				<title>Reset your Velvoo password</title>
			</head>
			<body style="margin: 0; padding: 0; background: #f4f7fb; color: #0f172a; font-family: Arial, sans-serif;">
				<div style="display: none; max-height: 0; overflow: hidden; opacity: 0;">
					Reset your Velvoo password and securely regain access to your account.
				</div>

				<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background: #f4f7fb; padding: 32px 16px;">
					<tr>
						<td align="center">
							<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width: 640px; background: #ffffff; border: 1px solid #e2e8f0; border-radius: 24px; overflow: hidden;">
								<tr>
									<td style="padding: 36px 40px; background: linear-gradient(135deg, #0f172a 0%, #0369a1 100%); color: #ffffff;">
										<div style="font-size: 12px; font-weight: 700; letter-spacing: 0.14em; text-transform: uppercase; opacity: 0.78; margin-bottom: 14px;">
											Velvoo account security
										</div>
										<h1 style="margin: 0 0 14px; font-size: 30px; line-height: 1.2; font-weight: 700;">
											Reset your password
										</h1>
										<p style="margin: 0; font-size: 16px; line-height: 1.7; color: rgba(255, 255, 255, 0.88);">
											We received a request to reset the password for your Velvoo account.
										</p>
									</td>
								</tr>

								<tr>
									<td style="padding: 40px;">
										<p style="margin: 0 0 18px; font-size: 16px; line-height: 1.7; color: #334155;">
											Use the secure button below to choose a new password. This link expires in <strong>1 hour</strong> for your protection.
										</p>

										<table role="presentation" cellspacing="0" cellpadding="0" style="margin: 30px 0 28px;">
											<tr>
												<td align="center" bgcolor="#0ea5e9" style="border-radius: 999px;">
													<a href="${resetUrlHref}" style="display: inline-block; padding: 15px 28px; font-size: 15px; font-weight: 700; line-height: 1; color: #ffffff; text-decoration: none;">
														Reset password
													</a>
												</td>
											</tr>
										</table>

										<p style="margin: 0 0 12px; font-size: 14px; line-height: 1.6; color: #475569;">
											If the button does not open, copy and paste this secure URL into your browser:
										</p>

										<div style="margin: 0 0 28px; padding: 16px 18px; background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 16px; font-size: 13px; line-height: 1.7; color: #0f172a; word-break: break-word;">
											${resetUrlString}
										</div>

										<div style="margin: 0 0 28px; padding: 18px 20px; background: #fff7ed; border: 1px solid #fdba74; border-radius: 16px;">
											<p style="margin: 0; font-size: 14px; line-height: 1.6; color: #9a3412;">
												If you did not request a password reset, you can safely ignore this email. Your current password will remain unchanged.
											</p>
										</div>

										<p style="margin: 0; font-size: 14px; line-height: 1.7; color: #64748b;">
											Need help? Contact Velvoo Support and our team will help you secure your account.
										</p>
									</td>
								</tr>

								<tr>
									<td style="padding: 24px 40px; background: #f8fafc; border-top: 1px solid #e2e8f0;">
										<p style="margin: 0; font-size: 12px; line-height: 1.7; color: #64748b;">
											This message was sent by Velvoo Marketplace. © ${year} Velvoo. All rights reserved.
										</p>
									</td>
								</tr>
							</table>
						</td>
					</tr>
				</table>
			</body>
			</html>
		`

		return this.sendEmail({
			to: email,
			subject: 'Reset your Velvoo password',
			text,
			html
		})
	}

	async sendAdminNotification(subject: string, message: string) {
		const adminEmail = this.configService.get(Variable.RESEND_FROM_EMAIL)

		return this.sendEmail({
			to: adminEmail,
			subject: `[ADMIN] ${subject}`,
			html: `
				<h2>Admin Notification</h2>
				<p>${message}</p>
				<p><small>Sent from Velvoo Marketplace</small></p>
			`
		})
	}
}
