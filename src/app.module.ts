import { Module } from '@nestjs/common'
import { ConfigModule } from '@nestjs/config'

import { AnalyticsModule } from './analytics/analytics.module'
import { AuthModule } from './auth/auth.module'
import { BannerModule } from './banner/banner.module'
import { CartModule } from './cart/cart.module'
import { CategoryModule } from './category/category.module'
import { ChatModule } from './chat/chat.module'
import { CommentModule } from './comment/comment.module'
import { EmailModule } from './email/email.module'
import { OrderModule } from './order/order.module'
import { ProductModule } from './product/product.module'
import { S3Module } from './s3/s3.module'
import { StripeModule } from './stripe/stripe.module'
import { UserModule } from './user/user.module'
import { WishlistModule } from './wishlist/wishlist.module'

@Module({
	imports: [
		ConfigModule.forRoot({ isGlobal: true }),
		S3Module,
		AnalyticsModule,
		AuthModule,
		BannerModule,
		UserModule,
		CategoryModule,
		ProductModule,
		OrderModule,
		CartModule,
		StripeModule,
		EmailModule,
		ChatModule,
		CommentModule,
		WishlistModule
	]
})
export class AppModule {}
