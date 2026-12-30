import { INestApplication, ValidationPipe } from "@nestjs/common";
import { json, NextFunction, Request, Response } from "express";
import { AllExceptionsFilter } from "./shared/filters/all-exceptions.filter";

/** HTTP behaviour shared by the real server and the end-to-end tests. */
export function configureHttp(app: INestApplication) {
  app.setGlobalPrefix("api/v1");
  // Documents travel as base64 (4 MB become about 5.4 MB). Only this route gets
  // the larger limit, everything else keeps the 100 KB default.
  // It is wrapped because Nest skips its own parser, for every route, when it
  // finds a middleware named "jsonParser" already registered.
  const parseDocument = json({ limit: "6mb" });
  app.use("/api/v1/documents", (req: Request, res: Response, next: NextFunction) => parseDocument(req, res, next));
  app.useGlobalPipes(new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }));
  app.useGlobalFilters(new AllExceptionsFilter());
}
