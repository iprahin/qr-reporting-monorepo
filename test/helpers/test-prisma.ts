import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '../../generated/prisma/client';

export function createTestPrismaClient(): PrismaClient {
	const databaseUrl = process.env.DATABASE_URL;

	if (!databaseUrl) {
		throw new Error('DATABASE_URL is not defined');
	}

	const adapter = new PrismaPg({
		connectionString: databaseUrl,
	});

	return new PrismaClient({ adapter });
}

export async function cleanDatabase(prisma: PrismaClient): Promise<void> {
	await prisma.notificationLog.deleteMany();
	await prisma.notificationDelivery.deleteMany();
	await prisma.processedEvent.deleteMany();
	await prisma.outboxEvent.deleteMany();
	await prisma.publicReportRequest.deleteMany();
	await prisma.report.deleteMany();
	await prisma.vehicle.deleteMany();
	await prisma.owner.deleteMany();
}
