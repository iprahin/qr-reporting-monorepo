import { Module } from '@nestjs/common';
import { DatabaseModule } from '@app/database';
import { AdminReportsController } from './admin-reports.controller';
import { AdminReportsService } from './admin-reports.service';
import { AdminTokenGuard } from './admin-token.guard';
import { NotificationLogModule } from '@notification-logs/notification-log.module';

@Module({
	imports: [DatabaseModule, NotificationLogModule],
	controllers: [AdminReportsController],
	providers: [AdminReportsService, AdminTokenGuard],
})
export class AdminReportsModule {}
