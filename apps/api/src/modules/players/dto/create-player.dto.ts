import { Type } from "class-transformer";
import { IsDate, IsInt, IsOptional, IsString, IsUUID, Matches, Min, MinLength, ValidateIf } from "class-validator";

export class CreatePlayerDto {
  @IsOptional()
  @IsString()
  organizationSlug?: string;

  @IsOptional()
  @IsUUID()
  userId?: string;

  @ValidateIf((dto: CreatePlayerDto) => !dto.userId)
  @IsString()
  @Matches(/^[a-zA-Z0-9._-]{3,40}$/)
  username?: string;

  @ValidateIf((dto: CreatePlayerDto) => !dto.userId)
  @IsString()
  @MinLength(8)
  password?: string;

  @ValidateIf((dto: CreatePlayerDto) => !dto.userId)
  @IsString()
  @MinLength(1)
  firstName?: string;

  @IsOptional()
  @IsString()
  lastName?: string;

  @IsOptional()
  @IsUUID()
  teamId?: string;

  @Type(() => Date)
  @IsDate()
  birthDate!: Date;

  @IsOptional()
  @IsInt()
  @Min(0)
  jerseyNumber?: number;
}
