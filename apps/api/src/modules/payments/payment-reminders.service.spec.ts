import { ConfigService } from "@nestjs/config";
import { PrismaService } from "../../prisma/prisma.service";
import { MailService } from "../mail/mail.service";
import { PaymentRemindersService } from "./payment-reminders.service";

function setup(payments: unknown[], sendMock: jest.Mock) {
  const findMany = jest.fn().mockResolvedValue(payments);
  const update = jest.fn().mockResolvedValue({});

  const prisma = {
    payment: { findMany, update },
  } as unknown as PrismaService;

  const mail = { send: sendMock } as unknown as MailService;
  const config = {
    get: jest.fn((key: string, fallback?: unknown) => {
      if (key === "PAYMENT_REMINDER_THROTTLE_MS") return "0";
      if (key === "FRONTEND_URL") return "https://www.courtvisionmanager.pro";
      return fallback;
    }),
  } as unknown as ConfigService;

  return { service: new PaymentRemindersService(prisma, mail, config), update };
}

describe("PaymentRemindersService.run", () => {
  it("deduplicates player and parent sharing the same email regardless of case", async () => {
    const sendMock = jest.fn().mockResolvedValue({ sent: true, messageId: "m1", attempts: 1 });
    const dueDate = new Date("2026-12-25T10:00:00.000Z");
    const { service, update } = setup(
      [
        {
          id: "pay-1",
          description: "Quota mensile dicembre",
          amountCents: 4500,
          dueDate,
          player: {
            user: { email: "Famiglia@Example.com", firstName: "Marco", lastName: "Rossi" },
            parents: [
              { parent: { email: "famiglia@example.com ", firstName: "Elena", lastName: "Bianchi" } },
              { parent: { email: "altro@example.com", firstName: "Luca", lastName: "Rossi" } },
            ],
          },
        },
      ],
      sendMock,
    );

    const summary = await service.run();

    expect(summary).toEqual({
      considered: 1,
      emailsSent: 2,
      emailsFailed: 0,
      paymentsReminded: 1,
    });
    expect(sendMock).toHaveBeenCalledTimes(2);
    expect(sendMock.mock.calls[0][0]).toMatchObject({
      to: "Famiglia@Example.com",
      category: "payment_reminder",
    });
    expect(sendMock.mock.calls[0][0].idempotencyKey).toMatch(/^payment-reminder:pay-1:famiglia@example\.com:\d{4}-\d{2}-\d{2}$/);
    expect(sendMock.mock.calls[0][0].text).toContain("Quota mensile dicembre");
    expect(update).toHaveBeenCalledTimes(1);
  });

  it("does not stamp remindedAt when every delivery attempt fails", async () => {
    const sendMock = jest.fn().mockResolvedValue({ sent: false, error: "Resend rejected (503)" });
    const { service, update } = setup(
      [
        {
          id: "pay-2",
          description: "Iscrizione",
          amountCents: 10000,
          dueDate: new Date("2026-12-20T10:00:00.000Z"),
          player: {
            user: { email: "player@example.com", firstName: "Giulia", lastName: "Verdi" },
            parents: [],
          },
        },
      ],
      sendMock,
    );

    const summary = await service.run();

    expect(summary).toEqual({
      considered: 1,
      emailsSent: 0,
      emailsFailed: 1,
      paymentsReminded: 0,
    });
    expect(update).not.toHaveBeenCalled();
  });
});
