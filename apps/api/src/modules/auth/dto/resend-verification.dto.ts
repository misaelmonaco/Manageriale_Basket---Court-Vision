import { IsOptional, IsString } from "class-validator";

export class ResendVerificationDto {
  @IsOptional()
  @IsString()
  identifier?: string;

  @IsOptional()
  @IsString()
  email?: string;
}
