import { Injectable, Logger } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { PrismaService } from "../../prisma/prisma.service";
import { MailService } from "../mail/mail.service";
import { trainingCreatedTemplate } from "../mail/mail.templates";

/** The server runs in UTC, the clubs do not. */
export function formatTrainingTime(startsAt: Date) {
  return new Intl.DateTimeFormat("it-IT", {
    weekday: "long",
    day: "numeric",
    month: "long",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "Europe/Rome",
  }).format(startsAt);
}

@Injectable()
export class TrainingNotifierService {
  private readonly logger = new Logger(TrainingNotifierService.name);
  /** One batch at a time: the provider limits how many emails it takes per second. */
  private queue: Promise<void> = Promise.resolve();

  constructor(
    private readonly prisma: PrismaService,
    private readonly mail: MailService,
    private readonly config: ConfigService,
  ) {}

  /** Returns at once: a whole team takes several seconds, and a failure must not undo the training. */
  enqueueCreated(trainingId: string) {
    this.queue = this.queue
      .then(() => this.sendCreated(trainingId))
      .catch((error) => this.logger.error(`Emails for training ${trainingId} failed.`, error));
    return this.queue;
  }

  private async sendCreated(trainingId: string) {
    if (!this.mail.isConfigured()) {
      this.logger.warn(`No mail provider is configured: no email sent for training ${trainingId}.`);
      return;
    }

    // Read when its turn comes: the training may have been changed or deleted.
    const training = await this.prisma.training.findUnique({
      where: { id: trainingId },
      include: {
        team: {
          select: {
            name: true,
            players: {
              where: { user: { isActive: true, email: { not: null } } },
              select: { user: { select: { id: true, email: true, firstName: true, lastName: true } } },
            },
          },
        },
      },
    });
    if (!training) return;

    const calendarUrl = `${this.config.get<string>("FRONTEND_URL", "http://localhost:3000").replace(/\/$/, "")}/dashboard/calendar`;
    const details = {
      title: training.title,
      teamName: training.team.name,
      when: formatTrainingTime(training.startsAt),
      location: training.location,
      notes: training.notes,
    };

    let sent = 0;
    for (const [index, { user }] of training.team.players.entries()) {
      if (!user?.email) continue;
      if (index > 0) await new Promise((resolve) => setTimeout(resolve, this.throttleMs()));
      const name = [user.firstName, user.lastName].filter(Boolean).join(" ") || user.email;
      const result = await this.mail.send({
        to: user.email,
        idempotencyKey: `training-created:${training.id}:${user.id}`,
        ...trainingCreatedTemplate(name, details, calendarUrl),
      });
      if (result.sent) sent += 1;
    }
    this.logger.log(`Training ${trainingId}: ${sent}/${training.team.players.length} emails sent.`);
  }

  private throttleMs() {
    const parsed = Number(this.config.get("TRAINING_EMAIL_THROTTLE_MS") || 600);
    return Number.isFinite(parsed) && parsed >= 0 ? parsed : 600;
  }
}
