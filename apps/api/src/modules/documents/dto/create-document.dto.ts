import { DocumentAudience } from "@prisma/client";
import { IsEnum, IsOptional, IsString, Matches, MaxLength } from "class-validator";

/** 4 MB of file content once base64-encoded, plus the data URL prefix. */
const MAX_DATA_URL_LENGTH = Math.ceil((4 * 1024 * 1024) / 3) * 4 + 256;

export class CreateDocumentDto {
  @IsString()
  @MaxLength(200)
  name!: string;

  @IsString()
  @MaxLength(150)
  mimeType!: string;

  /** File content as a base64 data URL. */
  @IsString()
  @MaxLength(MAX_DATA_URL_LENGTH, { message: "Il file supera il limite massimo di 4 MB." })
  @Matches(/^data:[^,]{0,200};base64,/, { message: "Formato del file non valido." })
  storageKey!: string;

  @IsOptional()
  @IsEnum(DocumentAudience)
  audience?: DocumentAudience;
}
