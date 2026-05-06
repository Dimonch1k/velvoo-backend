import {
	Body,
	Controller,
	Delete,
	Get,
	Post,
	Put,
	UsePipes,
	ValidationPipe
} from '@nestjs/common'

import { Auth } from 'src/auth/decorators/auth.decorator'
import { CurrentUser } from 'src/auth/decorators/user.decorator'

import { ChangePasswordDto } from '../dto/change-password.dto'
import { SetProfileImageDto } from '../dto/set-profile-image.dto'
import { UpdateUserInfoDto } from '../dto/update-user-info.dto'
import { UserService } from '../user.service'

@Auth()
@Controller('users')
export class UserController {
	constructor(private readonly userService: UserService) {}

	@Get('profile')
	getProfile(@CurrentUser('id') id: string) {
		return this.userService.getProfile(id)
	}

	@Put('profile/info')
	updateProfileInfo(
		@CurrentUser('id') id: string,
		@Body() dto: UpdateUserInfoDto
	) {
		return this.userService.updateProfileInfo(id, dto)
	}

	@Put('profile/password')
	changePassword(
		@CurrentUser('id') id: string,
		@Body() dto: ChangePasswordDto
	) {
		return this.userService.changePassword(id, dto)
	}

	@Post('profile/image')
	@UsePipes(new ValidationPipe({ whitelist: true, transform: true }))
	uploadProfileImage(
		@CurrentUser('id') id: string,
		@Body() dto: SetProfileImageDto
	) {
		return this.userService.setProfileImage(id, dto)
	}

	@Delete('profile/image')
	deleteProfileImage(@CurrentUser('id') id: string) {
		return this.userService.deleteProfileImage(id)
	}

	@Delete('account')
	deleteAccount(@CurrentUser('id') user_id: string) {
		return this.userService.deleteAccount(user_id)
	}
}
