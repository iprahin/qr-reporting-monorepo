import {
	BadRequestException,
	Injectable,
	NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '@app/database';
import {
	EVENT_TYPE,
	NOTIFICATION_CHANNEL,
	NOTIFICATION_LOG_STATUS,
	OUTBOX_STATUS,
	REPORT_STATUS,
	RABBIT_ROUTING_KEY,
	ReportCreatedEvent,
} from '@app/contracts';
import { createUuidV7, isUuidV7 } from '../common/uuid-v7';
import { NotificationLogService } from '@notification-logs/notification-log.service';

@Injectable()
export class AdminReportsService {
	constructor(
		private readonly prisma: PrismaService,
		private readonly notificationLogs: NotificationLogService,
	) {}

	async retryReport(reportId: string) {
		if (!isUuidV7(reportId)) {
			throw new BadRequestException('Invalid report id');
		}

		const result = await this.prisma.$transaction(async (tx) => {
			const report = await tx.report.findUnique({
				where: {
					id: reportId,
				},
				select: {
					id: true,
					vehicleId: true,
					ownerId: true,
					issueTypeCode: true,
					statusCode: true,
					createdAt: true,
				},
			});

			if (!report) {
				throw new NotFoundException('Report not found');
			}

			if (
				report.statusCode !== REPORT_STATUS.FAILED &&
				report.statusCode !== REPORT_STATUS.NEEDS_REVIEW
			) {
				throw new BadRequestException('Report is not retryable');
			}

			const eventId = createUuidV7();

			const event: ReportCreatedEvent = {
				eventId,
				reportId: report.id,
				vehicleId: report.vehicleId,
				ownerId: report.ownerId,
				issueTypeCode: report.issueTypeCode,
				createdAt: new Date().toISOString(),
			};

			await tx.report.update({
				where: {
					id: report.id,
				},
				data: {
					statusCode: REPORT_STATUS.PENDING,
					isProcessed: false,
					errorText: null,
				},
			});

			await tx.outboxEvent.create({
				data: {
					id: eventId,
					reportId: report.id,
					typeCode: EVENT_TYPE.REPORT_CREATED,
					routingKey: RABBIT_ROUTING_KEY,
					payload: event,
					statusCode: OUTBOX_STATUS.PENDING,
				},
			});

			await this.notificationLogs.create(
				{
					deliveryId: null,
					eventId,
					reportId: report.id,
					channelCode: NOTIFICATION_CHANNEL.TELEGRAM,
					statusCode: NOTIFICATION_LOG_STATUS.MANUAL_RETRY_CREATED,
					message: 'Manual retry created by admin',
					metadata: {
						previousStatusCode: report.statusCode,
					},
				},
				tx,
			);

			return {
				success: true,
				message: 'Manual retry created',
				reportId: report.id,
				eventId,
			};
		});

		return result;
	}
}
