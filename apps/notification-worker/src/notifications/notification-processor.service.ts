import { Injectable, Logger } from '@nestjs/common';
import {
	ISSUE_TYPE_LABEL,
	NOTIFICATION_CHANNEL,
	NOTIFICATION_LOG_STATUS,
	NOTIFICATION_STATUS,
	REPORT_STATUS,
	VEHICLE_TYPE_LABEL,
	ReportCreatedEvent,
} from '@app/contracts';
import { trace } from '@opentelemetry/api';
import {
	ReportClaimService,
	ReportForNotification,
} from '../reports/report-claim.service';
import { TelegramService } from '../telegram/telegram.service';
import { PrismaService } from '@app/database';
import { NotificationLogService } from '@notification-logs/notification-log.service';

const tracer = trace.getTracer('notification-worker.processor');

@Injectable()
export class NotificationProcessorService {
	private readonly logger = new Logger(NotificationProcessorService.name);

	constructor(
		private readonly prisma: PrismaService,
		private readonly telegram: TelegramService,
		private readonly reportClaimService: ReportClaimService,
		private readonly notificationLogs: NotificationLogService,
	) {}

	async process(event: ReportCreatedEvent): Promise<void> {
		return tracer.startActiveSpan('notification.process', async (span) => {
			try {
				span.setAttribute('event.id', event.eventId);
				span.setAttribute('report.id', event.reportId);
				span.setAttribute('vehicle.id', event.vehicleId);
				span.setAttribute('owner.id', event.ownerId);

				await this.processInternal(event);

				span.setAttribute('notification.status', 'processed');
			} catch (error) {
				span.recordException(error as Error);
				throw error;
			} finally {
				span.end();
			}
		});
	}

	private async processInternal(event: ReportCreatedEvent): Promise<void> {
		const report =
			await this.reportClaimService.claimReportForProcessing(event);

		if (!report) {
			this.logger.warn(`Event skipped: ${event.eventId}`);
			return;
		}

		const chatId = this.resolveTelegramChatId(report);

		const delivery = await this.createOrGetTelegramDelivery(event, chatId);

		if (delivery.statusCode === NOTIFICATION_STATUS.SENT) {
			this.logger.warn(`Notification already sent: ${event.eventId}`);
			return;
		}

		await this.prisma.notificationDelivery.update({
			where: {
				id: delivery.id,
			},
			data: {
				statusCode: NOTIFICATION_STATUS.SENDING,
				attemptCount: {
					increment: 1,
				},
				lastError: null,
			},
		});

		await this.notificationLogs.create({
			deliveryId: delivery.id,
			eventId: event.eventId,
			reportId: event.reportId,
			channelCode: NOTIFICATION_CHANNEL.TELEGRAM,
			statusCode: NOTIFICATION_LOG_STATUS.SENDING,
			message: 'Telegram sending started',
		});

		const notificationText = this.buildTelegramMessage(report);

		const telegramMessageId = await tracer.startActiveSpan(
			'telegram.send_message',
			async (span) => {
				try {
					span.setAttribute('telegram.chat_id', chatId);
					span.setAttribute('report.id', event.reportId);
					span.setAttribute('event.id', event.eventId);

					const result = await this.telegram.sendMessage(
						chatId,
						notificationText,
					);

					if (result !== null) {
						span.setAttribute('telegram.message_id', result);
					}

					return result;
				} catch (error) {
					span.recordException(error as Error);
					throw error;
				} finally {
					span.end();
				}
			},
		);

		await this.prisma.$transaction(async (tx) => {
			await tx.notificationDelivery.update({
				where: {
					id: delivery.id,
				},
				data: {
					statusCode: NOTIFICATION_STATUS.SENT,
					externalMessageId:
						telegramMessageId === null ? null : String(telegramMessageId),
					sentAt: new Date(),
					lastError: null,
				},
			});

			await this.notificationLogs.create(
				{
					deliveryId: delivery.id,
					eventId: event.eventId,
					reportId: event.reportId,
					channelCode: NOTIFICATION_CHANNEL.TELEGRAM,
					statusCode: NOTIFICATION_LOG_STATUS.SENT,
					message: 'Telegram message accepted',
					metadata: {
						telegramMessageId,
					},
				},
				tx,
			);

			await tx.processedEvent.create({
				data: {
					id: event.eventId,
					reportId: event.reportId,
				},
			});

			await tx.report.update({
				where: {
					id: event.reportId,
				},
				data: {
					statusCode: REPORT_STATUS.SENT,
					isProcessed: true,
					errorText: null,
				},
			});
		});

		this.logger.log(`Report sent: ${event.reportId}`);
	}

	private resolveTelegramChatId(report: ReportForNotification): string {
		if (report.owner.telegramChatId) {
			return report.owner.telegramChatId;
		}

		const fallbackChatId = this.telegram.getFallbackChatId();

		if (process.env.NODE_ENV !== 'production' && fallbackChatId) {
			return fallbackChatId;
		}

		throw new Error('Owner telegram chat id is not defined');
	}

	private async createOrGetTelegramDelivery(
		event: ReportCreatedEvent,
		chatId: string,
	) {
		const existingDelivery = await this.prisma.notificationDelivery.findUnique({
			where: {
				eventId_channelCode: {
					eventId: event.eventId,
					channelCode: NOTIFICATION_CHANNEL.TELEGRAM,
				},
			},
		});

		if (existingDelivery) {
			return existingDelivery;
		}

		const delivery = await this.prisma.notificationDelivery.create({
			data: {
				id: event.eventId,
				eventId: event.eventId,
				reportId: event.reportId,
				channelCode: NOTIFICATION_CHANNEL.TELEGRAM,
				recipient: chatId,
				statusCode: NOTIFICATION_STATUS.PENDING,
			},
		});

		await this.notificationLogs.create({
			deliveryId: delivery.id,
			eventId: event.eventId,
			reportId: event.reportId,
			channelCode: NOTIFICATION_CHANNEL.TELEGRAM,
			statusCode: NOTIFICATION_LOG_STATUS.CREATED,
			message: 'Telegram delivery created',
			metadata: {
				recipient: chatId,
			},
		});

		return delivery;
	}

	private buildTelegramMessage(report: ReportForNotification): string {
		const vehicleType =
			VEHICLE_TYPE_LABEL[report.vehicle.typeCode] ?? 'Unknown vehicle type';

		const issueType =
			ISSUE_TYPE_LABEL[report.issueTypeCode] ?? 'Unknown issue type';

		return [
			'New vehicle report',
			'',
			`Report ID: ${report.id}`,
			`Issue: ${issueType}`,
			'',
			`Vehicle: ${vehicleType}`,
			`Title: ${report.vehicle.title}`,
			`Plate: ${report.vehicle.plateNumber ?? 'N/A'}`,
			'',
			`Owner: ${report.owner.fullName}`,
			`Owner phone: ${report.owner.phone ?? 'N/A'}`,
			'',
			`Message: ${report.message ?? 'N/A'}`,
			'',
			`Created at: ${report.createdAt.toISOString()}`,
		].join('\n');
	}
}
