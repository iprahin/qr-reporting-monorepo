import { Module } from '@nestjs/common';
import { NotificationLogService } from './notification-log.service';
import { DatabaseModule } from '@app/database';

@Module({
	imports: [DatabaseModule],
	providers: [NotificationLogService],
	exports: [NotificationLogService],
})
export class NotificationLogModule {}
