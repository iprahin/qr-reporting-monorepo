import { PrismaClient } from '../generated/prisma/client';
import { NotificationLogService } from '@notification-logs/notification-log.service';
import { NOTIFICATION_CHANNEL, NOTIFICATION_LOG_STATUS } from '@app/contracts';
import { cleanDatabase, createTestPrismaClient } from './helpers/test-prisma';
import { createOwnerWithVehicle } from './helpers/test-data';
import { v7 as uuidv7 } from 'uuid';

describe('NotificationLogService', () => {
	let prisma: PrismaClient;
	let service: NotificationLogService;

	beforeAll(() => {
		prisma = createTestPrismaClient();
		service = new NotificationLogService(prisma as never);
	});

	beforeEach(async () => {
		await cleanDatabase(prisma);
	});

	afterAll(async () => {
		await prisma.$disconnect();
	});

	it('creates notification log', async () => {
		const { owner, vehicle } = await createOwnerWithVehicle(prisma);

		const report = await prisma.report.create({
			data: {
				id: uuidv7(),
				vehicleId: vehicle.id,
				ownerId: owner.id,
				issueTypeCode: 1,
				message: 'Vehicle blocks the exit',
			},
		});

		const eventId = uuidv7();

		await service.create({
			deliveryId: null,
			eventId,
			reportId: report.id,
			channelCode: NOTIFICATION_CHANNEL.TELEGRAM,
			statusCode: NOTIFICATION_LOG_STATUS.CREATED,
			message: 'Test log created',
			metadata: {
				source: 'test',
			},
		});

		const logs = await prisma.notificationLog.findMany({
			where: {
				eventId,
			},
		});

		expect(logs).toHaveLength(1);
		expect(logs[0].message).toBe('Test log created');
		expect(logs[0].statusCode).toBe(NOTIFICATION_LOG_STATUS.CREATED);
	});

	it('rolls back notification log when transaction fails', async () => {
		const { owner, vehicle } = await createOwnerWithVehicle(prisma);

		const report = await prisma.report.create({
			data: {
				id: uuidv7(),
				vehicleId: vehicle.id,
				ownerId: owner.id,
				issueTypeCode: 1,
				message: 'Vehicle blocks the exit',
			},
		});

		const eventId = uuidv7();

		await expect(
			prisma.$transaction(async (tx) => {
				await service.create(
					{
						deliveryId: null,
						eventId,
						reportId: report.id,
						channelCode: NOTIFICATION_CHANNEL.TELEGRAM,
						statusCode: NOTIFICATION_LOG_STATUS.CREATED,
						message: 'This log should be rolled back',
					},
					tx,
				);

				throw new Error('Rollback transaction');
			}),
		).rejects.toThrow('Rollback transaction');

		const logCount = await prisma.notificationLog.count({
			where: {
				eventId,
			},
		});

		expect(logCount).toBe(0);
	});
});
