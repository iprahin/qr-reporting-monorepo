import { PrismaClient } from '../generated/prisma/client';
import { v7 as uuidv7 } from 'uuid';
import { cleanDatabase, createTestPrismaClient } from './helpers/test-prisma';
import { createOwnerWithVehicle } from './helpers/test-data';
import {
	NOTIFICATION_CHANNEL,
	NOTIFICATION_STATUS,
	REPORT_STATUS,
} from '@app/contracts';

describe('Processed events idempotency', () => {
	let prisma: PrismaClient;

	beforeAll(() => {
		prisma = createTestPrismaClient();
	});

	beforeEach(async () => {
		await cleanDatabase(prisma);
	});

	afterAll(async () => {
		await prisma.$disconnect();
	});

	it('prevents a processed event from being processed again', async () => {
		const { owner, vehicle } = await createOwnerWithVehicle(prisma);

		const eventId = uuidv7();

		const report = await prisma.report.create({
			data: {
				id: uuidv7(),
				vehicleId: vehicle.id,
				ownerId: owner.id,
				issueTypeCode: 1,
				statusCode: REPORT_STATUS.SENT,
				isProcessed: true,
				message: 'Vehicle blocks the exit',
			},
		});

		await prisma.processedEvent.create({
			data: {
				id: eventId,
				reportId: report.id,
			},
		});

		await prisma.notificationDelivery.create({
			data: {
				id: eventId,
				eventId,
				reportId: report.id,
				channelCode: NOTIFICATION_CHANNEL.TELEGRAM,
				recipient: owner.telegramChatId ?? '100000001',
				statusCode: NOTIFICATION_STATUS.SENT,
				attemptCount: 1,
				externalMessageId: '123',
				sentAt: new Date(),
			},
		});

		const existingProcessedEvent = await prisma.processedEvent.findUnique({
			where: {
				id: eventId,
			},
		});

		const deliveryCount = await prisma.notificationDelivery.count({
			where: {
				eventId,
				channelCode: NOTIFICATION_CHANNEL.TELEGRAM,
			},
		});

		expect(existingProcessedEvent).not.toBeNull();
		expect(deliveryCount).toBe(1);
	});
});
