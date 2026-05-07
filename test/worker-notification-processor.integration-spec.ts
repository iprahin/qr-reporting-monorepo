import { Test } from '@nestjs/testing';
import { PrismaClient } from '../generated/prisma/client';
import { v7 as uuidv7 } from 'uuid';
import { NotificationProcessorService } from '../apps/notification-worker/src/notifications/notification-processor.service';
import { ReportClaimService } from '../apps/notification-worker/src/reports/report-claim.service';
import { TelegramService } from '../apps/notification-worker/src/telegram/telegram.service';
import {
	NOTIFICATION_CHANNEL,
	NOTIFICATION_STATUS,
	REPORT_STATUS,
	ReportCreatedEvent,
} from '@app/contracts';
import { cleanDatabase, createTestPrismaClient } from './helpers/test-prisma';
import { createOwnerWithVehicle } from './helpers/test-data';
import { DatabaseModule } from '@app/database';
import { NotificationLogService } from '@notification-logs/notification-log.service';

describe('NotificationProcessorService', () => {
	let prisma: PrismaClient;
	let processor: NotificationProcessorService;

	const telegramMock = {
		sendMessage: jest.fn<Promise<number | null>, [string, string]>(),
		getFallbackChatId: jest.fn<string | null, []>(),
	};

	beforeAll(async () => {
		prisma = createTestPrismaClient();

		const moduleRef = await Test.createTestingModule({
			imports: [DatabaseModule],
			providers: [
				NotificationLogService,
				ReportClaimService,
				NotificationProcessorService,
				{
					provide: TelegramService,
					useValue: telegramMock,
				},
			],
		}).compile();

		processor = moduleRef.get(NotificationProcessorService);
	});

	beforeEach(async () => {
		await cleanDatabase(prisma);
		telegramMock.sendMessage.mockReset();
		telegramMock.getFallbackChatId.mockReset();

		telegramMock.sendMessage.mockResolvedValue(12345);
		telegramMock.getFallbackChatId.mockReturnValue('100000001');
	});

	afterAll(async () => {
		await prisma.$disconnect();
	});

	it('sends Telegram only once when the same event is processed twice', async () => {
		const { owner, vehicle } = await createOwnerWithVehicle(prisma);

		const report = await prisma.report.create({
			data: {
				id: uuidv7(),
				vehicleId: vehicle.id,
				ownerId: owner.id,
				issueTypeCode: 1,
				statusCode: REPORT_STATUS.PENDING,
				message: 'Vehicle blocks the exit',
			},
		});

		const event: ReportCreatedEvent = {
			eventId: uuidv7(),
			reportId: report.id,
			vehicleId: vehicle.id,
			ownerId: owner.id,
			issueTypeCode: report.issueTypeCode,
			createdAt: new Date().toISOString(),
		};

		await processor.process(event);
		await processor.process(event);

		expect(telegramMock.sendMessage).toHaveBeenCalledTimes(1);

		const updatedReport = await prisma.report.findUniqueOrThrow({
			where: {
				id: report.id,
			},
		});

		expect(updatedReport.statusCode).toBe(REPORT_STATUS.SENT);
		expect(updatedReport.isProcessed).toBe(true);

		const processedEventCount = await prisma.processedEvent.count({
			where: {
				id: event.eventId,
			},
		});

		expect(processedEventCount).toBe(1);

		const deliveryCount = await prisma.notificationDelivery.count({
			where: {
				eventId: event.eventId,
				channelCode: NOTIFICATION_CHANNEL.TELEGRAM,
			},
		});

		expect(deliveryCount).toBe(1);

		const delivery = await prisma.notificationDelivery.findUniqueOrThrow({
			where: {
				eventId_channelCode: {
					eventId: event.eventId,
					channelCode: NOTIFICATION_CHANNEL.TELEGRAM,
				},
			},
		});

		expect(delivery.statusCode).toBe(NOTIFICATION_STATUS.SENT);
		expect(delivery.attemptCount).toBe(1);
		expect(delivery.externalMessageId).toBe('12345');
		expect(delivery.sentAt).not.toBeNull();
	});

	it('sends Telegram only once under concurrent duplicate processing', async () => {
		const { owner, vehicle } = await createOwnerWithVehicle(prisma);

		const report = await prisma.report.create({
			data: {
				id: uuidv7(),
				vehicleId: vehicle.id,
				ownerId: owner.id,
				issueTypeCode: 1,
				statusCode: REPORT_STATUS.PENDING,
				message: 'Vehicle blocks the exit',
			},
		});

		const event: ReportCreatedEvent = {
			eventId: uuidv7(),
			reportId: report.id,
			vehicleId: vehicle.id,
			ownerId: owner.id,
			issueTypeCode: report.issueTypeCode,
			createdAt: new Date().toISOString(),
		};

		await Promise.all([
			processor.process(event),
			processor.process(event),
			processor.process(event),
			processor.process(event),
			processor.process(event),
		]);

		expect(telegramMock.sendMessage).toHaveBeenCalledTimes(1);

		const updatedReport = await prisma.report.findUniqueOrThrow({
			where: {
				id: report.id,
			},
		});

		expect(updatedReport.statusCode).toBe(REPORT_STATUS.SENT);

		const processedEventCount = await prisma.processedEvent.count({
			where: {
				id: event.eventId,
			},
		});

		expect(processedEventCount).toBe(1);

		const deliveryCount = await prisma.notificationDelivery.count({
			where: {
				reportId: report.id,
				channelCode: NOTIFICATION_CHANNEL.TELEGRAM,
			},
		});

		expect(deliveryCount).toBe(1);
	});

	it('does not mark report as Sent when Telegram fails', async () => {
		telegramMock.sendMessage.mockRejectedValueOnce(
			new Error('Telegram request failed'),
		);

		const { owner, vehicle } = await createOwnerWithVehicle(prisma);

		const report = await prisma.report.create({
			data: {
				id: uuidv7(),
				vehicleId: vehicle.id,
				ownerId: owner.id,
				issueTypeCode: 1,
				statusCode: REPORT_STATUS.PENDING,
				message: 'Vehicle blocks the exit',
			},
		});

		const event: ReportCreatedEvent = {
			eventId: uuidv7(),
			reportId: report.id,
			vehicleId: vehicle.id,
			ownerId: owner.id,
			issueTypeCode: report.issueTypeCode,
			createdAt: new Date().toISOString(),
		};

		await expect(processor.process(event)).rejects.toThrow(
			'Telegram request failed',
		);

		expect(telegramMock.sendMessage).toHaveBeenCalledTimes(1);

		const updatedReport = await prisma.report.findUniqueOrThrow({
			where: {
				id: report.id,
			},
		});

		expect(updatedReport.statusCode).toBe(REPORT_STATUS.PROCESSING);
		expect(updatedReport.isProcessed).toBe(false);

		const processedEventCount = await prisma.processedEvent.count({
			where: {
				id: event.eventId,
			},
		});

		expect(processedEventCount).toBe(0);

		const delivery = await prisma.notificationDelivery.findUniqueOrThrow({
			where: {
				eventId_channelCode: {
					eventId: event.eventId,
					channelCode: NOTIFICATION_CHANNEL.TELEGRAM,
				},
			},
		});

		expect(delivery.statusCode).toBe(NOTIFICATION_STATUS.SENDING);
		expect(delivery.attemptCount).toBe(1);
		expect(delivery.sentAt).toBeNull();
	});
});
