import { INestApplication } from "@nestjs/common";
import { NestFactory } from "@nestjs/core";
import { Role } from "@prisma/client";
import * as bcrypt from "bcrypt";
import { AddressInfo } from "node:net";

/**
 * Drives the real application against a real PostgreSQL database. Everything in
 * that database is deleted, hence the check on its name.
 */
const databaseUrl = process.env.DATABASE_URL ?? "";
if (!/_test(\?|$)/.test(databaseUrl)) {
  throw new Error("The e2e tests need DATABASE_URL to point to a database whose name ends with _test.");
}

Object.assign(process.env, {
  NODE_ENV: "test",
  JWT_ACCESS_SECRET: "e2e-access-secret-e2e-access-secret-1",
  JWT_REFRESH_SECRET: "e2e-refresh-secret-e2e-refresh-secret",
  BCRYPT_SALT_ROUNDS: "4",
  EMAIL_VERIFICATION_REQUIRED: "false",
  // Empty values win over a local .env, so no email can be sent.
  MAIL_PROVIDER: "",
  RESEND_API_KEY: "",
  SMTP_HOST: "",
});

import { AppModule } from "../src/app.module";
import { configureHttp } from "../src/app.setup";
import { AuditLogService } from "../src/modules/audit-log/audit-log.service";
import { MailService } from "../src/modules/mail/mail.service";
import { PrismaService } from "../src/prisma/prisma.service";

const PASSWORD = "Password123!";
type Json = Record<string, any>;

describe("CourtVision API", () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let base: string;
  let clientIp = 0;

  async function call(method: string, path: string, token?: string, body?: unknown) {
    const response = await fetch(base + path, {
      method,
      headers: {
        "content-type": "application/json",
        // A new address each time keeps the rate limiter out of the way.
        "cf-connecting-ip": `10.0.0.${(clientIp += 1)}`,
        ...(token ? { authorization: `Bearer ${token}` } : {}),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const text = await response.text();
    return { status: response.status, body: (text ? JSON.parse(text) : null) as Json, text };
  }

  async function createUser(organizationId: string | null, username: string, role: Role) {
    return prisma.user.create({
      data: {
        organizationId,
        username,
        email: `${username}@example.com`,
        emailVerifiedAt: new Date(),
        passwordHash: await bcrypt.hash(PASSWORD, 4),
        firstName: username,
        lastName: "Test",
        role,
      },
    });
  }

  async function login(username: string, password = PASSWORD) {
    const response = await call("POST", "/auth/login", undefined, { identifier: username, password });
    expect(response.status).toBe(200);
    return response.body;
  }

  async function seedClub(name: string) {
    const organization = await prisma.organization.create({ data: { name, slug: name } });
    const team = await prisma.team.create({
      data: { organizationId: organization.id, name: "U17", category: "U17", season: "2026/27" },
    });
    await createUser(organization.id, `${name}-director`, Role.DIRECTOR);
    const coachUser = await createUser(organization.id, `${name}-coach`, Role.COACH);
    const coach = await prisma.coach.create({ data: { organizationId: organization.id, userId: coachUser.id } });
    const players: Json[] = [];
    for (const n of [1, 2]) {
      const user = await createUser(organization.id, `${name}-player${n}`, Role.PLAYER);
      const player = await prisma.player.create({
        data: { organizationId: organization.id, userId: user.id, teamId: team.id, birthDate: new Date("2010-01-01") },
      });
      await prisma.payment.create({
        data: {
          organizationId: organization.id,
          playerId: player.id,
          description: `Quota ${name} ${n}`,
          amountCents: 1000,
          dueDate: new Date("2027-01-31"),
        },
      });
      players.push(player);
    }
    return { organization, team, coach, players: players as [Json, Json] };
  }

  let alfa: Awaited<ReturnType<typeof seedClub>>;
  let beta: Awaited<ReturnType<typeof seedClub>>;
  let director: string;

  beforeAll(async () => {
    app = await NestFactory.create(AppModule, { rawBody: true, logger: false });
    configureHttp(app);
    await app.listen(0, "127.0.0.1");
    base = `http://127.0.0.1:${(app.getHttpServer().address() as AddressInfo).port}/api/v1`;
    prisma = app.get(PrismaService);
  });

  afterAll(async () => {
    await app?.close();
  });

  beforeEach(async () => {
    await prisma.auditLog.deleteMany();
    await prisma.user.deleteMany();
    await prisma.organization.deleteMany();
    alfa = await seedClub("alfa");
    beta = await seedClub("beta");
    director = (await login("alfa-director")).accessToken;
  });

  it("does not let a stranger join a club through its slug", async () => {
    const registration = {
      username: "intruder",
      email: "intruder@example.com",
      password: PASSWORD,
      birthDate: "1990-01-01",
      organizationSlug: "alfa",
    };
    expect((await call("POST", "/auth/register", undefined, { ...registration, role: "DIRECTOR" })).status).toBe(409);

    expect((await call("POST", "/auth/register", undefined, { ...registration, role: "COACH" })).status).toBe(201);
    const { accessToken } = await login("intruder");
    expect((await call("GET", "/players", accessToken)).status).toBe(403);
  });

  it("keeps clubs isolated from each other", async () => {
    const foreign = beta.players[0].id;
    expect((await call("GET", `/players/${foreign}`, director)).status).toBe(404);
    expect((await call("DELETE", `/players/${foreign}`, director)).status).toBe(404);
    expect((await call("POST", `/players/${foreign}/parents`, director, { username: "x.parent", password: PASSWORD, firstName: "X" })).status).toBe(404);
    expect((await call("GET", "/payments", director)).body.total).toBe(2);
    expect(await prisma.player.count({ where: { organizationId: beta.organization.id } })).toBe(2);
  });

  it("shows directors the unassigned profiles of no other club", async () => {
    await prisma.player.update({
      where: { id: beta.players[0].id },
      data: { teamId: null, assignmentStatus: "UNASSIGNED" },
    });
    await prisma.player.update({ where: { id: alfa.players[0].id }, data: { teamId: null } });
    const free = await prisma.player.create({ data: { birthDate: new Date("2010-01-01"), assignmentStatus: "UNASSIGNED" } });

    const shown = (await call("GET", "/unassigned", director)).body.players.map((item: Json) => item.id);
    expect(shown.sort()).toEqual([alfa.players[0].id, free.id].sort());
    await prisma.player.delete({ where: { id: free.id } });
  });

  it("never returns a password hash", async () => {
    const player = (await login("alfa-player1")).accessToken;
    for (const [path, token] of [
      ["/payments", player],
      ["/payments", director],
      ["/players", director],
      [`/players/${alfa.players[0].id}`, director],
      [`/teams/${alfa.team.id}`, director],
      ["/coaches", director],
      ["/unassigned", director],
    ] as const) {
      const response = await call("GET", path, token);
      expect(response.status).toBe(200);
      expect(response.text).not.toContain("passwordHash");
    }
  });

  it("accepts each refresh token once", async () => {
    const session = await login("alfa-player1");
    expect((await call("POST", "/auth/refresh", undefined, { refreshToken: session.refreshToken })).status).toBe(200);
    expect((await call("POST", "/auth/refresh", undefined, { refreshToken: session.refreshToken })).status).toBe(403);
  });

  it("closes a user's sessions when the director resets the password", async () => {
    const session = await login("alfa-player1");
    expect((await call("GET", "/overview", session.accessToken)).status).toBe(200);
    const reset = await call("PATCH", `/auth/users/${session.user.id}/password`, director, { password: "NuovaPassword1!" });
    expect(reset.status).toBe(200);
    expect((await call("GET", "/overview", session.accessToken)).status).toBe(401);
    expect((await call("POST", "/auth/refresh", undefined, { refreshToken: session.refreshToken })).status).toBe(403);
  });

  it("stores a 4 MB document and serves its content only to its audience", async () => {
    const storageKey = `data:application/pdf;base64,${Buffer.alloc(4 * 1024 * 1024, 1).toString("base64")}`;
    const document = { name: "Regolamento", mimeType: "application/pdf", storageKey, audience: "COACHES" };
    const created = await call("POST", "/documents", director, document);
    expect(created.status).toBe(201);
    expect(created.body.storageKey).toBeUndefined();

    const coach = (await login("alfa-coach")).accessToken;
    const list = await call("GET", "/documents", coach);
    expect(list.text).not.toContain("base64");
    expect((await call("GET", `/documents/${created.body.id}/content`, coach)).body.storageKey).toBe(storageKey);

    const player = (await login("alfa-player1")).accessToken;
    expect((await call("GET", `/documents/${created.body.id}/content`, player)).status).toBe(404);
    const foreignCoach = (await login("beta-coach")).accessToken;
    expect((await call("GET", `/documents/${created.body.id}/content`, foreignCoach)).status).toBe(404);

    expect((await call("POST", "/documents", director, { ...document, storageKey: "javascript:alert(1)" })).status).toBe(400);
    expect((await call("POST", "/documents", director, { ...document, storageKey: "x".repeat(7 * 1024 * 1024) })).status).toBe(413);
  });

  it("filters the calendar by date range", async () => {
    for (const day of ["2026-12-31", "2027-01-15", "2027-02-01"]) {
      const response = await call("POST", "/trainings", director, {
        teamId: alfa.team.id,
        title: day,
        startsAt: `${day}T18:00:00.000Z`,
        endsAt: `${day}T19:00:00.000Z`,
        location: "Palestra",
      });
      expect(response.status).toBe(201);
    }
    const january = "from=2027-01-01T00:00:00.000Z&to=2027-02-01T00:00:00.000Z";
    const trainings = await call("GET", `/trainings?${january}`, director);
    expect(trainings.body.data.map((item: Json) => item.title)).toEqual(["2027-01-15"]);
    expect((await call("GET", `/matches?${january}`, director)).status).toBe(200);
  });

  it("announces a training to its team and collects the answers", async () => {
    const mail = app.get(MailService);
    jest.spyOn(mail, "isConfigured").mockReturnValue(true);
    const send = jest.spyOn(mail, "send").mockResolvedValue({ sent: true });
    const otherTeam = await prisma.team.create({
      data: { organizationId: alfa.organization.id, name: "U19", category: "U19", season: "2026/27" },
    });
    await prisma.player.update({ where: { id: alfa.players[1].id }, data: { teamId: otherTeam.id } });

    const coach = (await login("alfa-coach")).accessToken;
    const player = (await login("alfa-player1")).accessToken;
    const outsider = (await login("alfa-player2")).accessToken;
    const foreigner = (await login("beta-player1")).accessToken;
    const training = {
      teamId: alfa.team.id,
      title: "Tecnica",
      startsAt: "2099-07-10T16:00:00.000Z",
      endsAt: "2099-07-10T18:00:00.000Z",
      location: "Palestra",
    };
    const { status, body } = await call("POST", "/trainings", coach, training);
    expect(status).toBe(201);
    const path = `/trainings/${body.id}/attendance`;

    await new Promise((resolve) => setTimeout(resolve, 300));
    expect(send.mock.calls.map(([input]) => input.to)).toEqual(["alfa-player1@example.com"]);
    expect((await call("GET", "/notifications", player)).body).toHaveLength(1);
    expect((await call("GET", "/notifications", outsider)).body).toHaveLength(0);

    expect((await call("GET", "/trainings/pending-attendance", player)).body).toHaveLength(1);
    expect((await call("GET", "/trainings/pending-attendance", outsider)).body).toHaveLength(0);
    expect((await call("GET", "/trainings", coach)).body.data[0].attendance).toEqual({ present: 0, absent: 0, pending: 1 });

    for (const token of [outsider, foreigner]) {
      expect((await call("PUT", path, token, { status: "PRESENT" })).status).toBe(404);
    }
    expect((await call("PUT", path, coach, { status: "PRESENT" })).status).toBe(403);
    expect((await call("PUT", path, player, { status: "FORSE" })).status).toBe(400);
    expect((await call("GET", path, player)).status).toBe(403);

    expect((await call("PUT", path, player, { status: "PRESENT" })).status).toBe(200);
    expect((await call("PUT", path, player, { status: "ABSENT" })).status).toBe(200);
    expect((await call("GET", "/trainings/pending-attendance", player)).body).toHaveLength(0);
    expect((await call("GET", "/trainings", player)).body.data[0].myAttendance).toBe("ABSENT");
    expect((await call("GET", path, coach)).body).toEqual([expect.objectContaining({ status: "ABSENT" })]);

    // The calendar form resends every field: only a real move asks again.
    await call("PATCH", `/trainings/${body.id}`, coach, { ...training, notes: "Portare acqua" });
    expect((await call("GET", "/trainings/pending-attendance", player)).body).toHaveLength(0);
    await call("PATCH", `/trainings/${body.id}`, coach, { startsAt: "2099-07-10T17:00:00.000Z" });
    expect((await call("GET", "/trainings/pending-attendance", player)).body).toHaveLength(1);
    expect((await call("GET", "/notifications", player)).body[0].body).toContain("19:00");

    await prisma.training.update({ where: { id: body.id }, data: { startsAt: new Date("2020-01-01") } });
    expect((await call("PUT", path, player, { status: "PRESENT" })).status).toBe(400);

    expect((await call("DELETE", `/trainings/${body.id}`, coach)).status).toBe(200);
    expect((await call("GET", "/notifications", player)).body).toHaveLength(0);
    jest.restoreAllMocks();
  });

  it("creates a parent who then sees only their own child", async () => {
    const [child, mate] = alfa.players;
    const created = await call("POST", `/players/${child.id}/parents`, director, {
      username: "genitore.uno",
      password: "Temporanea1!",
      firstName: "Anna",
    });
    expect(created.status).toBe(201);
    expect((await call("GET", "/players/parents", director)).body).toHaveLength(1);

    const challenge = await login("genitore.uno", "Temporanea1!");
    expect(challenge.requiresOnboarding).toBe(true);
    const onboarding = await call("POST", "/auth/complete-onboarding", undefined, {
      onboardingToken: challenge.onboardingToken,
      username: "genitore.uno",
      email: "anna@example.com",
      password: PASSWORD,
    });
    expect(onboarding.status).toBe(200);

    const parent = (await login("genitore.uno")).accessToken;
    const overview = await call("GET", "/overview", parent);
    expect(overview.body.role).toBe("PARENT");
    expect(overview.body.payments.map((item: Json) => item.playerId)).toEqual([child.id]);
    expect((await call("GET", `/players/${mate.id}`, parent)).status).toBe(403);

    const team = await call("GET", `/teams/${alfa.team.id}`, parent);
    const shown = team.body.players.find((item: Json) => item.id === mate.id);
    expect(shown).toMatchObject({ birthDate: null, medicalExpiresAt: null, payments: [], user: { email: null } });

    // Second child: the existing account is linked, not duplicated.
    const linked = await call("POST", `/players/${mate.id}/parents`, director, { parentId: created.body.id });
    expect(linked.status).toBe(201);
    expect((await call("GET", "/players", parent)).body.total).toBe(2);
    expect((await call("DELETE", `/players/${mate.id}/parents/${created.body.id}`, director)).status).toBe(200);
    expect((await call("GET", "/players", parent)).body.total).toBe(1);
  });

  it("keeps payments away from coaches", async () => {
    const coach = (await login("alfa-coach")).accessToken;
    expect((await call("GET", "/payments", coach)).status).toBe(403);
    expect((await call("GET", `/teams/${alfa.team.id}`, coach)).text).not.toContain("amountCents");
    expect((await call("GET", `/players/${alfa.players[0].id}`, coach)).text).not.toContain("amountCents");
  });

  it("deletes the login together with a player or coach", async () => {
    const open = (await login("alfa-player1")).accessToken;
    expect((await call("DELETE", `/players/${alfa.players[0].id}`, director)).status).toBe(200);
    expect((await call("DELETE", `/coaches/${alfa.coach.id}`, director)).status).toBe(200);
    expect((await call("GET", "/overview", open)).status).toBe(401);
    for (const identifier of ["alfa-player1", "alfa-coach"]) {
      expect((await call("POST", "/auth/login", undefined, { identifier, password: PASSWORD })).status).toBe(401);
    }
  });

  it("records changes without storing the request body", async () => {
    const response = await call("POST", "/notifications", director, { type: "INFO", title: "Avviso", body: "Testo riservato" });
    expect(response.status).toBe(201);
    await new Promise((resolve) => setTimeout(resolve, 200));

    const entries = await prisma.auditLog.findMany();
    expect(entries).toHaveLength(1);
    expect(entries[0]).toMatchObject({
      organizationId: alfa.organization.id,
      role: "DIRECTOR",
      method: "POST",
      path: `/api/v1/notifications#${response.body.id}`,
    });
    expect(JSON.stringify(entries)).not.toContain("riservato");

    const page = await call("GET", "/audit-log", director);
    expect(page.body).toMatchObject({ total: 1, data: [{ userName: "alfa-director Test", method: "POST" }] });
    expect((await call("GET", "/audit-log", (await login("beta-director")).accessToken)).body.total).toBe(0);
    expect((await call("GET", "/audit-log", (await login("alfa-coach")).accessToken)).status).toBe(403);

    await prisma.auditLog.updateMany({ data: { createdAt: new Date("2020-01-01") } });
    await app.get(AuditLogService).deleteExpired();
    expect(await prisma.auditLog.count()).toBe(0);
  });
});
