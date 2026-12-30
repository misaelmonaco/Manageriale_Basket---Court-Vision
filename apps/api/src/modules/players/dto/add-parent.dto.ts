import { IsOptional, IsString, IsUUID, Matches, MinLength, ValidateIf } from "class-validator";

export class AddParentDto {
  /** Existing PARENT account, e.g. for a second child. */
  @IsOptional()
  @IsUUID()
  parentId?: string;

  @ValidateIf((dto: AddParentDto) => !dto.parentId)
  @IsString()
  @Matches(/^[a-zA-Z0-9._-]{3,40}$/)
  username?: string;

  @ValidateIf((dto: AddParentDto) => !dto.parentId)
  @IsString()
  @MinLength(8)
  password?: string;

  @ValidateIf((dto: AddParentDto) => !dto.parentId)
  @IsString()
  @MinLength(1)
  firstName?: string;

  @IsOptional()
  @IsString()
  lastName?: string;
}
