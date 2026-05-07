import { Body, Controller, Headers, Param, Post } from '@nestjs/common';
import {
	ApiBadRequestResponse,
	ApiConflictResponse,
	ApiCreatedResponse,
	ApiHeader,
	ApiNotFoundResponse,
	ApiOperation,
	ApiParam,
	ApiTags,
	ApiTooManyRequestsResponse,
} from '@nestjs/swagger';
import { CreateReportResponseDto } from './report-response.dto';
import { ReportsService } from './reports.service';
import { CreateReportDTO } from './create-report.dto';

@ApiTags('public-reports')
@Controller('public')
export class ReportsController {
	constructor(private readonly reportsService: ReportsService) {}

	@Post('reports/:vehicleId')
	@ApiOperation({
		summary: 'Create public vehicle report',
		description:
			'Creates a report for a vehicle scanned via QR code. Requires Idempotency-Key header.',
	})
	@ApiParam({
		name: 'vehicleId',
		description: 'Vehicle UUID v7',
		example: '0196a3f4-f2f2-7d92-a2a5-9d5c9f7d4001',
	})
	@ApiHeader({
		name: 'Idempotency-Key',
		required: true,
		description:
			'Unique key for one logical report creation attempt. Same key + same payload returns the same response.',
		example: 'report-form-019-test-key-0001',
	})
	@ApiCreatedResponse({
		description: 'Report accepted',
		type: CreateReportResponseDto,
	})
	@ApiBadRequestResponse({
		description:
			'Invalid vehicle id, invalid issue type, invalid message, or missing Idempotency-Key',
	})
	@ApiConflictResponse({
		description: 'Idempotency-Key payload mismatch or request still processing',
	})
	@ApiTooManyRequestsResponse({
		description: 'Too many reports for this vehicle',
	})
	@ApiNotFoundResponse({
		description: 'Vehicle not found',
	})
	createReport(
		@Param('vehicleId') vehicleId: string,
		@Headers('idempotency-key') idempotencyKey: string | undefined,
		@Body() body: CreateReportDTO,
	) {
		return this.reportsService.createReport(vehicleId, body, idempotencyKey);
	}
}
