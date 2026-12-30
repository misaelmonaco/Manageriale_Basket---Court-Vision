import { AttendanceStatus } from "@prisma/client";
import { IsEnum } from "class-validator";

export class SetAttendanceDto {
  @IsEnum(AttendanceStatus)
  status!: AttendanceStatus;
}
