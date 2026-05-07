import { Module } from '@nestjs/common';
import { ReportConsumerService } from './report-consumer.service';
import { TelegramModule } from '../telegram/telegram.module';
import { DatabaseModule } from '@app/database';
import { ReportClaimService } from '../reports/report-claim.service';
import { NotificationProcessorService } from '../notifications/notification-processor.service';
import { ReportFailureService } from '../reports/report-failure.service';
import { NotificationLogModule } from '@notification-logs/notification-log.module';

@Module({
	imports: [DatabaseModule, TelegramModule, NotificationLogModule],
	providers: [
		ReportConsumerService,
		ReportClaimService,
		ReportFailureService,
		NotificationProcessorService,
	],
})
export class RabbitModule {}
