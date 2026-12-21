import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";
import { IsOptional, IsString, MinLength } from "class-validator";

export class LoginDto {
  @ApiPropertyOptional({ example: "mario.rossi oppure director@club.com" })
  @IsOptional()
  @IsString()
  identifier?: string;

  @ApiPropertyOptional({ example: "director@club.com" })
  @IsOptional()
  @IsString()
  email?: string;

  @ApiProperty({ minLength: 8 })
  @IsString()
  @MinLength(8)
  password!: string;
}
