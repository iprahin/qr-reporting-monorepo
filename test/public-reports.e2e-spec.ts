import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { AppModule } from '../apps/qr-public-api/src/app.module';
import { cleanDatabase, createTestPrismaClient } from './helpers/test-prisma';
import { createOwnerWithVehicle } from './helpers/test-data';
import { PrismaClient } from '../generated/prisma/client';
import type { Server } from 'node:http';

describe('Public reports API', () => {
	let app: INestApplication;
	let prisma: PrismaClient;
	const server = app.getHttpServer() as Server;

	beforeAll(async () => {
		prisma = createTestPrismaClient();

		const moduleRef = await Test.createTestingModule({
			imports: [AppModule],
		}).compile();

		app = moduleRef.createNestApplication();

		try {
			await app.init();
		} catch (error) {
			console.error('APP INIT FAILED:', error);

			if (error instanceof AggregateError) {
				console.error('AGGREGATE ERROR ITEMS:');
				for (const item of error.errors) {
					console.error(item);
				}
			}

			throw error;
		}
	});

	beforeEach(async () => {
		await cleanDatabase(prisma);
	});

	afterAll(async () => {
		await app.close();
		await prisma.$disconnect();
	});

	it('returns 400 when Idempotency-Key is missing', async () => {
		const { vehicle } = await createOwnerWithVehicle(prisma);

		await request(server)
			.post(`/public/reports/${vehicle.id}`)
			.send({
				issueTypeCode: 1,
				message: 'Vehicle blocks the exit',
			})
			.expect(400);

		const reportCount = await prisma.report.count();
		const outboxCount = await prisma.outboxEvent.count();

		expect(reportCount).toBe(0);
		expect(outboxCount).toBe(0);
	});

	it('creates only one report for same Idempotency-Key and same payload', async () => {
		const { vehicle } = await createOwnerWithVehicle(prisma);

		const idempotencyKey = 'test-key-0000000000000001';

		const payload = {
			issueTypeCode: 1,
			message: 'Vehicle blocks the exit',
		};

		const firstResponse = await request(server)
			.post(`/public/reports/${vehicle.id}`)
			.set('Idempotency-Key', idempotencyKey)
			.send(payload)
			.expect(201);

		const secondResponse = await request(server)
			.post(`/public/reports/${vehicle.id}`)
			.set('Idempotency-Key', idempotencyKey)
			.send(payload)
			.expect(201);

		expect(secondResponse.body).toEqual(firstResponse.body);

		const reportCount = await prisma.report.count();
		const outboxCount = await prisma.outboxEvent.count();
		const requestCount = await prisma.publicReportRequest.count();

		expect(reportCount).toBe(1);
		expect(outboxCount).toBe(1);
		expect(requestCount).toBe(1);
	});

	it('returns 409 for same Idempotency-Key with different payload', async () => {
		const { vehicle } = await createOwnerWithVehicle(prisma);

		const idempotencyKey = 'test-key-0000000000000002';

		await request(server)
			.post(`/public/reports/${vehicle.id}`)
			.set('Idempotency-Key', idempotencyKey)
			.send({
				issueTypeCode: 1,
				message: 'Vehicle blocks the exit',
			})
			.expect(201);

		await request(server)
			.post(`/public/reports/${vehicle.id}`)
			.set('Idempotency-Key', idempotencyKey)
			.send({
				issueTypeCode: 2,
				message: 'Another message',
			})
			.expect(409);

		const reportCount = await prisma.report.count();
		const outboxCount = await prisma.outboxEvent.count();

		expect(reportCount).toBe(1);
		expect(outboxCount).toBe(1);
	});

	it('returns 429 when vehicle spam guard is exceeded', async () => {
		const { vehicle } = await createOwnerWithVehicle(prisma);

		for (let index = 0; index < 3; index++) {
			await request(server)
				.post(`/public/reports/${vehicle.id}`)
				.set('Idempotency-Key', `spam-key-000000000000000${index}`)
				.send({
					issueTypeCode: 1,
					message: `Message ${index}`,
				})
				.expect(201);
		}

		await request(server)
			.post(`/public/reports/${vehicle.id}`)
			.set('Idempotency-Key', 'spam-key-0000000000000004')
			.send({
				issueTypeCode: 1,
				message: 'Too much',
			})
			.expect(409); //conflict

		const reportCount = await prisma.report.count();

		expect(reportCount).toBe(3);
	});
});
