import { Module } from '@nestjs/common';
import { DatabaseModule } from '@app/database';
import { RecoveryService } from './recovery.service';
import { NotificationLogModule } from '@notification-logs/notification-log.module';

@Module({
	imports: [DatabaseModule, NotificationLogModule],
	providers: [RecoveryService],
})
export class RecoveryModule {}
