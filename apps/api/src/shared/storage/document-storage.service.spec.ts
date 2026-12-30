import { ServiceUnavailableException } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { createServer, Server } from "node:http";
import { AddressInfo } from "node:net";
import { PrismaService } from "../../prisma/prisma.service";
import { DocumentStorageService } from "./document-storage.service";

const FILE = `data:text/plain;base64,${Buffer.from("ciao").toString("base64")}`;

/** A bucket reduced to a map, reached over real HTTP. */
describe("DocumentStorageService", () => {
  const objects = new Map<string, Buffer>();
  let server: Server;
  let endpoint: string;

  function service(settings: Record<string, string>) {
    const config = {
      get: (key: string) => settings[key],
      getOrThrow: (key: string) => settings[key],
    } as unknown as ConfigService;
    const storage = new DocumentStorageService({} as PrismaService, config);
    jest.spyOn(storage["logger"], "error").mockImplementation();
    return storage;
  }

  const bucket = () =>
    service({
      DOCUMENTS_S3_ENDPOINT: endpoint,
      DOCUMENTS_S3_BUCKET: "docs",
      DOCUMENTS_S3_ACCESS_KEY_ID: "id",
      DOCUMENTS_S3_SECRET_ACCESS_KEY: "secret",
    });

  beforeAll(async () => {
    server = createServer((req, res) => {
      const chunks: Buffer[] = [];
      req.on("data", (chunk) => chunks.push(chunk));
      req.on("end", () => {
        const path = req.url ?? "";
        if (!req.headers.authorization?.startsWith("AWS4-HMAC-SHA256")) return res.writeHead(403).end();
        if (req.method === "PUT") objects.set(path, Buffer.concat(chunks));
        if (req.method === "DELETE") objects.delete(path);
        if (req.method === "GET" && !objects.has(path)) return res.writeHead(404).end();
        return res.writeHead(200).end(req.method === "GET" ? objects.get(path) : undefined);
      });
    });
    await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
    endpoint = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  });

  afterAll(() => new Promise((resolve) => server.close(resolve)));

  it("keeps the file in the database when no bucket is configured", async () => {
    expect(await service({}).save("org", FILE, "text/plain")).toBe(FILE);
  });

  it("stores, reads and deletes a file in the bucket", async () => {
    const storage = bucket();
    const key = await storage.save("org", FILE, "text/plain");
    expect(key).toMatch(/^s3:org\//);
    expect([...objects.values()].map(String)).toEqual(["ciao"]);
    expect(await storage.load(key, "text/plain")).toBe(FILE);

    await storage.remove([key, FILE]);
    expect(objects.size).toBe(0);
    await expect(storage.load(key, "text/plain")).rejects.toBeInstanceOf(ServiceUnavailableException);
  });

  it("still reads files saved before the bucket was configured", async () => {
    expect(await bucket().load(FILE, "text/plain")).toBe(FILE);
  });
});
