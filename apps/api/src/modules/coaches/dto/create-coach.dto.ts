import { IsOptional, IsString, IsUUID, Matches, MinLength, ValidateIf } from "class-validator";

export class CreateCoachDto {
  @IsOptional()
  @IsString()
  organizationSlug?: string;

  @IsOptional()
  @IsUUID()
  userId?: string;

  @ValidateIf((dto: CreateCoachDto) => !dto.userId)
  @IsString()
  @Matches(/^[a-zA-Z0-9._-]{3,40}$/)
  username?: string;

  @ValidateIf((dto: CreateCoachDto) => !dto.userId)
  @IsString()
  @MinLength(8)
  password?: string;

  @ValidateIf((dto: CreateCoachDto) => !dto.userId)
  @IsString()
  @MinLength(1)
  firstName?: string;

  @IsOptional()
  @IsString()
  lastName?: string;

  @IsOptional()
  @IsString()
  licenseNumber?: string;
}
