import { Module } from "@nestjs/common";
import { MailModule } from "../mail/mail.module";
import { TrainingNotifierService } from "./training-notifier.service";
import { TrainingsController } from "./trainings.controller";
import { TrainingsService } from "./trainings.service";

@Module({
  imports: [MailModule],
  controllers: [TrainingsController],
  providers: [TrainingsService, TrainingNotifierService],
})
export class TrainingsModule {}
