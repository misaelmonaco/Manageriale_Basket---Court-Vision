import { ApiProperty } from "@nestjs/swagger";
import { IsEmail, IsString, Matches, MinLength } from "class-validator";

export class CompleteOnboardingDto {
  @ApiProperty()
  @IsString()
  onboardingToken!: string;

  @ApiProperty({ example: "mario.rossi" })
  @IsString()
  @Matches(/^[a-zA-Z0-9._-]{3,40}$/)
  username!: string;

  @ApiProperty({ example: "mario.rossi@example.com" })
  @IsEmail()
  email!: string;

  @ApiProperty({ minLength: 8 })
  @IsString()
  @MinLength(8)
  password!: string;
}
