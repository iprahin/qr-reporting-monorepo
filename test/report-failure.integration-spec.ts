import { PrismaClient } from '../generated/prisma/client';
import { v7 as uuidv7 } from 'uuid';
import { ReportFailureService } from '../apps/notification-worker/src/reports/report-failure.service';
import {
	NOTIFICATION_CHANNEL,
	NOTIFICATION_STATUS,
	REPORT_STATUS,
} from '@app/contracts';
import { cleanDatabase, createTestPrismaClient } from './helpers/test-prisma';
import { createOwnerWithVehicle } from './helpers/test-data';

describe('ReportFailureService', () => {
	let prisma: PrismaClient;
	let service: ReportFailureService;

	beforeAll(() => {
		prisma = createTestPrismaClient();
		service = new ReportFailureService(prisma as never);
	});

	beforeEach(async () => {
		await cleanDatabase(prisma);
	});

	afterAll(async () => {
		await prisma.$disconnect();
	});

	it('resets Processing report and Sending delivery back to Pending', async () => {
		const { owner, vehicle } = await createOwnerWithVehicle(prisma);

		const eventId = uuidv7();

		const report = await prisma.report.create({
			data: {
				id: uuidv7(),
				vehicleId: vehicle.id,
				ownerId: owner.id,
				issueTypeCode: 1,
				statusCode: REPORT_STATUS.PROCESSING,
				message: 'Vehicle blocks the exit',
			},
		});

		await prisma.notificationDelivery.create({
			data: {
				id: eventId,
				eventId,
				reportId: report.id,
				channelCode: NOTIFICATION_CHANNEL.TELEGRAM,
				recipient: owner.telegramChatId ?? '100000001',
				statusCode: NOTIFICATION_STATUS.SENDING,
				attemptCount: 1,
			},
		});

		await service.resetReportToPending(report.id, 'Telegram failed');

		const updatedReport = await prisma.report.findUniqueOrThrow({
			where: {
				id: report.id,
			},
		});

		expect(updatedReport.statusCode).toBe(REPORT_STATUS.PENDING);
		expect(updatedReport.isProcessed).toBe(false);
		expect(updatedReport.errorText).toBe('Telegram failed');

		const delivery = await prisma.notificationDelivery.findUniqueOrThrow({
			where: {
				eventId_channelCode: {
					eventId,
					channelCode: NOTIFICATION_CHANNEL.TELEGRAM,
				},
			},
		});

		expect(delivery.statusCode).toBe(NOTIFICATION_STATUS.PENDING);
		expect(delivery.lastError).toBe('Telegram failed');
	});

	it('marks Processing report and Sending delivery as Failed', async () => {
		const { owner, vehicle } = await createOwnerWithVehicle(prisma);

		const eventId = uuidv7();

		const report = await prisma.report.create({
			data: {
				id: uuidv7(),
				vehicleId: vehicle.id,
				ownerId: owner.id,
				issueTypeCode: 1,
				statusCode: REPORT_STATUS.PROCESSING,
				message: 'Vehicle blocks the exit',
			},
		});

		await prisma.notificationDelivery.create({
			data: {
				id: eventId,
				eventId,
				reportId: report.id,
				channelCode: NOTIFICATION_CHANNEL.TELEGRAM,
				recipient: owner.telegramChatId ?? '100000001',
				statusCode: NOTIFICATION_STATUS.SENDING,
				attemptCount: 3,
			},
		});

		await service.markReportAsFailed(report.id, 'Max retries exceeded');

		const updatedReport = await prisma.report.findUniqueOrThrow({
			where: {
				id: report.id,
			},
		});

		expect(updatedReport.statusCode).toBe(REPORT_STATUS.FAILED);
		expect(updatedReport.isProcessed).toBe(true);
		expect(updatedReport.errorText).toBe('Max retries exceeded');

		const delivery = await prisma.notificationDelivery.findUniqueOrThrow({
			where: {
				eventId_channelCode: {
					eventId,
					channelCode: NOTIFICATION_CHANNEL.TELEGRAM,
				},
			},
		});

		expect(delivery.statusCode).toBe(NOTIFICATION_STATUS.FAILED);
		expect(delivery.lastError).toBe('Max retries exceeded');
	});
});
