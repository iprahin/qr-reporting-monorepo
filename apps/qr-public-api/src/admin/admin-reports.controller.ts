import { Controller, Param, Post, UseGuards } from '@nestjs/common';
import {
	ApiBadRequestResponse,
	ApiCreatedResponse,
	ApiHeader,
	ApiNotFoundResponse,
	ApiOperation,
	ApiParam,
	ApiSecurity,
	ApiTags,
	ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import { AdminReportsService } from './admin-reports.service';
import { AdminRetryResponseDto } from './admin-retry-response.dto';
import { AdminTokenGuard } from './admin-token.guard';

@ApiTags('admin-reports')
@ApiSecurity('admin-token')
@ApiHeader({
	name: 'X-Admin-Token',
	required: true,
	description: 'Admin token',
	example: 'secret',
})
@Controller('admin/reports')
@UseGuards(AdminTokenGuard)
export class AdminReportsController {
	constructor(private readonly adminReportsService: AdminReportsService) {}

	@Post(':reportId/retry')
	@ApiOperation({
		summary: 'Create manual retry for failed or review-needed report',
		description:
			'Creates a new outbox event for a report with Failed or Needs review status.',
	})
	@ApiParam({
		name: 'reportId',
		description: 'Report UUID v7',
		example: '0196a3f5-7f3a-7f87-8d4b-9fdc2c15a001',
	})
	@ApiCreatedResponse({
		description: 'Manual retry created',
		type: AdminRetryResponseDto,
	})
	@ApiUnauthorizedResponse({
		description: 'Missing or invalid X-Admin-Token',
	})
	@ApiBadRequestResponse({
		description: 'Invalid report id or report is not retryable',
	})
	@ApiNotFoundResponse({
		description: 'Report not found',
	})
	retryReport(@Param('reportId') reportId: string) {
		return this.adminReportsService.retryReport(reportId);
	}
}
