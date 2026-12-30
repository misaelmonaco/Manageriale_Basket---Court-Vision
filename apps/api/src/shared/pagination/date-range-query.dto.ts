import { Type } from "class-transformer";
import { IsDate, IsOptional } from "class-validator";
import { PageQueryDto } from "./page-query.dto";

/** Paged list restricted to events starting in [from, to). */
export class DateRangeQueryDto extends PageQueryDto {
  @IsOptional()
  @Type(() => Date)
  @IsDate()
  from?: Date;

  @IsOptional()
  @Type(() => Date)
  @IsDate()
  to?: Date;
}

export function startsAtRange(query: DateRangeQueryDto) {
  if (!query.from && !query.to) return {};
  return { startsAt: { gte: query.from, lt: query.to } };
}
