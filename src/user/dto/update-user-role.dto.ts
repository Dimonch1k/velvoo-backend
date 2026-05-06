import { IsEnum } from 'class-validator'

import { Role } from 'prisma/generated/prisma'

export class UpdateUserRoleDto {
	@IsEnum(Role, { message: 'Role must be one of: ADMIN, SELLER, CUSTOMER' })
	role: Role
}
