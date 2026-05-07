import { Body, Controller, Headers, Param, Post } from '@nestjs/common';
import { ReportsService } from './reports.service';
import type { CreateReportDTO } from './create-report.dto';

@Controller('public')
export class ReportsController {
	constructor(private readonly reportsService: ReportsService) {}

	@Post('reports/:vehicleId')
	createReport(
		@Param('vehicleId') vehicleId: string,
		@Headers('idempotency-key') idempotencyKey: string | undefined,
		@Body() body: CreateReportDTO,
	) {
		return this.reportsService.createReport(vehicleId, body, idempotencyKey);
	}
}
