import { Controller, Param, Post, UseGuards } from '@nestjs/common';
import { AdminTokenGuard } from './admin-token.guard';
import { AdminReportsService } from './admin-reports.service';

@Controller('admin/reports')
@UseGuards(AdminTokenGuard)
export class AdminReportsController {
	constructor(private readonly adminReportsService: AdminReportsService) {}

	@Post(':reportId/retry')
	retryReport(@Param('reportId') reportId: string) {
		return this.adminReportsService.retryReport(reportId);
	}
}
