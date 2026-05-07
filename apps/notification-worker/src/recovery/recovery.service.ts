import {
	Injectable,
	Logger,
	OnModuleDestroy,
	OnModuleInit,
} from '@nestjs/common';
import {
	NOTIFICATION_LOG_STATUS,
	NOTIFICATION_STATUS,
	REPORT_STATUS,
} from '@app/contracts';
import { PrismaService } from '@app/database';
import { NotificationLogService } from '@notification-logs/notification-log.service';

const RECOVERY_INTERVAL_MS = 60_000;
const PROCESSING_TIMEOUT_MS = 5 * 60_000;

@Injectable()
export class RecoveryService implements OnModuleInit, OnModuleDestroy {
	private readonly logger = new Logger(RecoveryService.name);
	private timer: NodeJS.Timeout | null = null;
	private isRunning = false;

	constructor(
		private readonly prisma: PrismaService,
		private readonly notificationLogs: NotificationLogService,
	) {}

	onModuleInit(): void {
		this.timer = setInterval(() => {
			void this.recoverStuckNotifications();
		}, RECOVERY_INTERVAL_MS);

		void this.recoverStuckNotifications();

		this.logger.log('Recovery service started');
	}

	onModuleDestroy(): void {
		if (this.timer) {
			clearInterval(this.timer);
		}
	}

	private async recoverStuckNotifications(): Promise<void> {
		if (this.isRunning) {
			return;
		}

		this.isRunning = true;

		try {
			await this.finalizeAlreadySentDeliveries();
			await this.markOldSendingAsUnknown();
			await this.resetSafeProcessingReports();
		} finally {
			this.isRunning = false;
		}
	}

	private getTimeoutDate(): Date {
		return new Date(Date.now() - PROCESSING_TIMEOUT_MS);
	}

	private async finalizeAlreadySentDeliveries(): Promise<void> {
		const deliveries = await this.prisma.notificationDelivery.findMany({
			where: {
				statusCode: NOTIFICATION_STATUS.SENT,
				report: {
					statusCode: REPORT_STATUS.PROCESSING,
				},
			},
			take: 50,
			orderBy: {
				updatedAt: 'asc',
			},
		});

		for (const delivery of deliveries) {
			await this.prisma.$transaction(async (tx) => {
				await tx.processedEvent.upsert({
					where: {
						id: delivery.eventId,
					},
					update: {},
					create: {
						id: delivery.eventId,
						reportId: delivery.reportId,
					},
				});

				await tx.report.update({
					where: {
						id: delivery.reportId,
					},
					data: {
						statusCode: REPORT_STATUS.SENT,
						isProcessed: true,
						errorText: null,
					},
				});

				await this.notificationLogs.create(
					{
						deliveryId: delivery.id,
						eventId: delivery.eventId,
						reportId: delivery.reportId,
						channelCode: delivery.channelCode,
						statusCode: NOTIFICATION_LOG_STATUS.SENT,
						message: 'Recovered report status from already sent delivery',
						metadata: {
							recovery: true,
						},
					},
					tx,
				);
			});

			this.logger.warn(
				`Recovered report from sent delivery: ${delivery.reportId}`,
			);
		}
	}

	private async markOldSendingAsUnknown(): Promise<void> {
		const timeoutDate = this.getTimeoutDate();

		const deliveries = await this.prisma.notificationDelivery.findMany({
			where: {
				statusCode: NOTIFICATION_STATUS.SENDING,
				updatedAt: {
					lt: timeoutDate,
				},
			},
			take: 50,
			orderBy: {
				updatedAt: 'asc',
			},
		});

		for (const delivery of deliveries) {
			await this.prisma.$transaction(async (tx) => {
				await tx.notificationDelivery.update({
					where: {
						id: delivery.id,
					},
					data: {
						statusCode: NOTIFICATION_STATUS.UNKNOWN,
						lastError:
							'Delivery was stuck in Sending. External delivery result is unknown.',
					},
				});

				await tx.report.updateMany({
					where: {
						id: delivery.reportId,
						statusCode: REPORT_STATUS.PROCESSING,
					},
					data: {
						statusCode: REPORT_STATUS.NEEDS_REVIEW,
						errorText:
							'Notification delivery result is unknown and requires manual review.',
					},
				});

				await this.notificationLogs.create(
					{
						deliveryId: delivery.id,
						eventId: delivery.eventId,
						reportId: delivery.reportId,
						channelCode: delivery.channelCode,
						statusCode: NOTIFICATION_LOG_STATUS.MARKED_UNKNOWN,
						message: 'Stuck Sending delivery marked as Unknown',
						metadata: {
							recovery: true,
							timeoutMs: PROCESSING_TIMEOUT_MS,
						},
					},
					tx,
				);
			});

			this.logger.warn(`Delivery marked as unknown: ${delivery.id}`);
		}
	}

	private async resetSafeProcessingReports(): Promise<void> {
		const timeoutDate = this.getTimeoutDate();

		const reports = await this.prisma.report.findMany({
			where: {
				statusCode: REPORT_STATUS.PROCESSING,
				updatedAt: {
					lt: timeoutDate,
				},
				notificationDeliveries: {
					none: {
						statusCode: {
							in: [
								NOTIFICATION_STATUS.SENDING,
								NOTIFICATION_STATUS.SENT,
								NOTIFICATION_STATUS.UNKNOWN,
							],
						},
					},
				},
			},
			take: 50,
			orderBy: {
				updatedAt: 'asc',
			},
		});

		for (const report of reports) {
			await this.prisma.report.update({
				where: {
					id: report.id,
				},
				data: {
					statusCode: REPORT_STATUS.PENDING,
					errorText: 'Recovered from stuck Processing status',
					isProcessed: false,
				},
			});

			this.logger.warn(`Report reset to Pending: ${report.id}`);
		}
	}
}
