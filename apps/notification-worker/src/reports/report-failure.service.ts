import { Injectable } from '@nestjs/common';
import { NOTIFICATION_STATUS, REPORT_STATUS } from '@app/contracts';
import { PrismaService } from '@app/database';

@Injectable()
export class ReportFailureService {
	constructor(private readonly prisma: PrismaService) {}

	async resetReportToPending(
		reportId: string,
		errorMessage: string,
	): Promise<void> {
		await this.prisma.$transaction(async (tx) => {
			await tx.report.updateMany({
				where: {
					id: reportId,
					statusCode: REPORT_STATUS.PROCESSING,
				},
				data: {
					statusCode: REPORT_STATUS.PENDING,
					errorText: errorMessage.slice(0, 1000),
					isProcessed: false,
				},
			});

			await tx.notificationDelivery.updateMany({
				where: {
					reportId,
					statusCode: {
						in: [NOTIFICATION_STATUS.PENDING, NOTIFICATION_STATUS.SENDING],
					},
				},
				data: {
					statusCode: NOTIFICATION_STATUS.PENDING,
					lastError: errorMessage.slice(0, 1000),
				},
			});
		});
	}

	async markReportAsFailed(
		reportId: string,
		errorMessage: string,
	): Promise<void> {
		await this.prisma.$transaction(async (tx) => {
			await tx.report.updateMany({
				where: {
					id: reportId,
					statusCode: {
						in: [REPORT_STATUS.PENDING, REPORT_STATUS.PROCESSING],
					},
				},
				data: {
					statusCode: REPORT_STATUS.FAILED,
					isProcessed: true,
					errorText: errorMessage.slice(0, 1000),
				},
			});

			await tx.notificationDelivery.updateMany({
				where: {
					reportId,
					statusCode: {
						in: [NOTIFICATION_STATUS.PENDING, NOTIFICATION_STATUS.SENDING],
					},
				},
				data: {
					statusCode: NOTIFICATION_STATUS.FAILED,
					lastError: errorMessage.slice(0, 1000),
				},
			});
		});
	}
}
