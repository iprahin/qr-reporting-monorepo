import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { v7 as uuidv7 } from 'uuid';
import { AppModule } from '../apps/qr-public-api/src/app.module';
import { PrismaClient } from '../generated/prisma/client';
import { cleanDatabase, createTestPrismaClient } from './helpers/test-prisma';
import { createOwnerWithVehicle } from './helpers/test-data';
import {
	EVENT_TYPE,
	NOTIFICATION_LOG_STATUS,
	OUTBOX_STATUS,
	REPORT_STATUS,
} from '@app/contracts';

import type { Server } from 'node:http';

type ManualRetryResponseBody = {
	success: boolean;
	reportId: string;
	eventId: string;
};

describe('Admin retry API', () => {
	let app: INestApplication;
	let prisma: PrismaClient;
	const server = app.getHttpServer() as Server;

	beforeAll(async () => {
		process.env.ADMIN_TOKEN = 'secret';

		prisma = createTestPrismaClient();

		const moduleRef = await Test.createTestingModule({
			imports: [AppModule],
		}).compile();

		app = moduleRef.createNestApplication();
		await app.init();
	});

	beforeEach(async () => {
		await cleanDatabase(prisma);
	});

	afterAll(async () => {
		await app.close();
		await prisma.$disconnect();
	});

	async function createReportWithStatus(statusCode: number) {
		const { owner, vehicle } = await createOwnerWithVehicle(prisma);

		return prisma.report.create({
			data: {
				id: uuidv7(),
				vehicleId: vehicle.id,
				ownerId: owner.id,
				issueTypeCode: 1,
				statusCode,
				isProcessed: statusCode === REPORT_STATUS.SENT,
				message: 'Vehicle blocks the exit',
			},
		});
	}

	it('returns 401 when X-Admin-Token is missing', async () => {
		const report = await createReportWithStatus(REPORT_STATUS.FAILED);

		await request(server).post(`/admin/reports/${report.id}/retry`).expect(401);

		const outboxCount = await prisma.outboxEvent.count();

		expect(outboxCount).toBe(0);
	});

	it('returns 401 when X-Admin-Token is invalid', async () => {
		const report = await createReportWithStatus(REPORT_STATUS.FAILED);

		await request(server)
			.post(`/admin/reports/${report.id}/retry`)
			.set('X-Admin-Token', 'wrong')
			.expect(401);

		const outboxCount = await prisma.outboxEvent.count();

		expect(outboxCount).toBe(0);
	});

	it('creates manual retry for Failed report', async () => {
		const report = await createReportWithStatus(REPORT_STATUS.FAILED);

		const response = await request(server)
			.post(`/admin/reports/${report.id}/retry`)
			.set('X-Admin-Token', 'secret')
			.expect(201);

		const body = response.body as ManualRetryResponseBody;

		expect(body.success).toBe(true);
		expect(body.reportId).toBe(report.id);
		expect(body.eventId).toBeDefined();

		const updatedReport = await prisma.report.findUniqueOrThrow({
			where: {
				id: report.id,
			},
		});

		expect(updatedReport.statusCode).toBe(REPORT_STATUS.PENDING);
		expect(updatedReport.isProcessed).toBe(false);
		expect(updatedReport.errorText).toBeNull();

		const outboxEvents = await prisma.outboxEvent.findMany({
			where: {
				reportId: report.id,
			},
		});

		expect(outboxEvents).toHaveLength(1);
		expect(outboxEvents[0].typeCode).toBe(EVENT_TYPE.REPORT_CREATED);
		expect(outboxEvents[0].statusCode).toBe(OUTBOX_STATUS.PENDING);

		const log = await prisma.notificationLog.findFirst({
			where: {
				reportId: report.id,
				statusCode: NOTIFICATION_LOG_STATUS.MANUAL_RETRY_CREATED,
			},
		});

		expect(log).not.toBeNull();
	});

	it('creates manual retry for Needs review report', async () => {
		const report = await createReportWithStatus(REPORT_STATUS.NEEDS_REVIEW);

		await request(server)
			.post(`/admin/reports/${report.id}/retry`)
			.set('X-Admin-Token', 'secret')
			.expect(201);

		const updatedReport = await prisma.report.findUniqueOrThrow({
			where: {
				id: report.id,
			},
		});

		expect(updatedReport.statusCode).toBe(REPORT_STATUS.PENDING);

		const outboxCount = await prisma.outboxEvent.count({
			where: {
				reportId: report.id,
			},
		});

		expect(outboxCount).toBe(1);
	});

	it('returns 400 when report is not retryable', async () => {
		const report = await createReportWithStatus(REPORT_STATUS.SENT);

		await request(server)
			.post(`/admin/reports/${report.id}/retry`)
			.set('X-Admin-Token', 'secret')
			.expect(400);

		const outboxCount = await prisma.outboxEvent.count({
			where: {
				reportId: report.id,
			},
		});

		expect(outboxCount).toBe(0);
	});
});
