import { Module } from '@nestjs/common'

import { PrismaService } from 'src/prisma.service'
import { S3Service } from 'src/s3/s3.service'

import { CommentController } from './comment.controller'
import { CommentService } from './comment.service'

@Module({
	controllers: [CommentController],
	providers: [CommentService, PrismaService, S3Service],
	exports: [CommentService]
})
export class CommentModule {}
