import { Module } from '@nestjs/common';
import { ReportsModule } from './reports/reports.module';
import { AdminReportsModule } from './admin/admin-reports.module';
import { HealthModule } from './health/health.module';

@Module({
	imports: [ReportsModule, AdminReportsModule, HealthModule],
})
export class AppModule {}
