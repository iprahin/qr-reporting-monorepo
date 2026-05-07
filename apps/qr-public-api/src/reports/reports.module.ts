import { Module } from '@nestjs/common';
import { RabbitModule } from '../rabbit/rabbit.module';
import { ReportsController } from './reports.controller';
import { ReportsService } from './reports.service';
import { RabbitPublisherService } from '../rabbit/rabbit-publisher.service';
import { DatabaseModule } from '@app/database';

@Module({
	imports: [DatabaseModule, RabbitModule],
	controllers: [ReportsController],
	providers: [ReportsService, RabbitPublisherService],
})
export class ReportsModule {}
