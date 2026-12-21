import { ApiProperty } from "@nestjs/swagger";
import { ProfileAssignmentStatus, Role } from "@prisma/client";

export class AuthUserDto {
  @ApiProperty()
  id!: string;

  @ApiProperty({ nullable: true })
  organizationId!: string | null;

  @ApiProperty({ required: false, nullable: true })
  username?: string | null;

  @ApiProperty({ nullable: true })
  email!: string | null;

  @ApiProperty({ enum: Role })
  role!: Role;

  @ApiProperty()
  firstName!: string;

  @ApiProperty()
  lastName!: string;
}

export class AuthResponseDto {
  @ApiProperty({ required: false })
  requiresOnboarding?: false;

  @ApiProperty()
  accessToken!: string;

  @ApiProperty()
  refreshToken!: string;

  @ApiProperty({ type: AuthUserDto })
  user!: AuthUserDto;

  @ApiProperty({ required: false, nullable: true })
  profileAssignment?: {
    assignedToOrganization: boolean;
    assignmentStatus: ProfileAssignmentStatus;
    organizationSlug: string | null;
  };
}

export class RegisterResponseDto {
  @ApiProperty()
  success!: boolean;

  @ApiProperty()
  requiresEmailVerification!: boolean;

  @ApiProperty()
  emailVerificationSent!: boolean;

  @ApiProperty()
  email!: string;

  @ApiProperty({ required: false, nullable: true })
  profileAssignment?: {
    assignedToOrganization: boolean;
    assignmentStatus: ProfileAssignmentStatus;
    organizationSlug: string | null;
  };
}
