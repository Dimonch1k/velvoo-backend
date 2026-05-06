import { Module } from '@nestjs/common'
import { ConfigModule } from '@nestjs/config'

import { PrismaService } from 'src/prisma.service'

import { BannerController } from './banner.controller'
import { BannerService } from './banner.service'

@Module({
	imports: [ConfigModule],
	controllers: [BannerController],
	providers: [BannerService, PrismaService]
})
export class BannerModule {}
