import { Injectable, Logger, ServiceUnavailableException } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { Prisma } from "@prisma/client";
import { AwsClient } from "aws4fetch";
import { randomUUID } from "node:crypto";
import { PrismaService } from "../../prisma/prisma.service";

const PREFIX = "s3:";
const TIMEOUT_MS = 20_000;

/**
 * Keeps document files in any S3-compatible bucket (Cloudflare R2, AWS S3, ...)
 * when one is configured, otherwise in the database as a data URL. The stored
 * value tells which one, so files saved before the switch stay readable.
 */
@Injectable()
export class DocumentStorageService {
  private readonly logger = new Logger(DocumentStorageService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService,
  ) {}

  /** Takes a base64 data URL and returns the value for `Document.storageKey`. */
  async save(organizationId: string, dataUrl: string, mimeType: string) {
    if (!this.config.get<string>("DOCUMENTS_S3_BUCKET")) return dataUrl;
    const key = `${organizationId}/${randomUUID()}`;
    const body = Buffer.from(dataUrl.slice(dataUrl.indexOf(",") + 1), "base64");
    await this.request("PUT", key, { body, headers: { "content-type": mimeType || "application/octet-stream" } });
    return PREFIX + key;
  }

  /** Returns the file as a data URL, wherever it is kept. */
  async load(storageKey: string, mimeType: string) {
    if (!storageKey.startsWith(PREFIX)) return storageKey;
    const response = await this.request("GET", storageKey.slice(PREFIX.length));
    const content = Buffer.from(await response.arrayBuffer()).toString("base64");
    return `data:${mimeType || "application/octet-stream"};base64,${content}`;
  }

  /** To be called before a deletion that takes documents with it. */
  async externalKeys(where: Prisma.DocumentWhereInput) {
    const documents = await this.prisma.document.findMany({
      where: { AND: [where, { storageKey: { startsWith: PREFIX } }] },
      select: { storageKey: true },
    });
    return documents.map((document) => document.storageKey);
  }

  /** The records are already gone, so a failure is logged and does not undo the deletion. */
  async remove(storageKeys: string[]) {
    for (const storageKey of storageKeys) {
      if (!storageKey.startsWith(PREFIX)) continue;
      try {
        await this.request("DELETE", storageKey.slice(PREFIX.length));
      } catch {
        this.logger.error(`File ${storageKey} must be deleted from the bucket by hand.`);
      }
    }
  }

  private async request(method: string, key: string, init: { body?: Buffer; headers?: Record<string, string> } = {}) {
    const endpoint = this.config.getOrThrow<string>("DOCUMENTS_S3_ENDPOINT").replace(/\/$/, "");
    const client = new AwsClient({
      accessKeyId: this.config.getOrThrow<string>("DOCUMENTS_S3_ACCESS_KEY_ID"),
      secretAccessKey: this.config.getOrThrow<string>("DOCUMENTS_S3_SECRET_ACCESS_KEY"),
      service: "s3",
      region: this.config.get<string>("DOCUMENTS_S3_REGION") || "auto",
      retries: 2,
    });

    let reason: string;
    try {
      const response = await client.fetch(`${endpoint}/${this.config.getOrThrow<string>("DOCUMENTS_S3_BUCKET")}/${key}`, {
        method,
        headers: init.headers,
        body: init.body ? new Uint8Array(init.body) : undefined,
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
      if (response.ok) return response;
      reason = `status ${response.status}`;
    } catch (error) {
      reason = error instanceof Error ? error.message : String(error);
    }
    this.logger.error(`Document storage: ${method} ${key} failed (${reason}).`);
    throw new ServiceUnavailableException("L'archivio dei documenti non è raggiungibile. Riprova tra poco.");
  }
}
