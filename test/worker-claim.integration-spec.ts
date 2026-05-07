import { PrismaClient } from '../generated/prisma/client';
import { v7 as uuidv7 } from 'uuid';
import { cleanDatabase, createTestPrismaClient } from './helpers/test-prisma';
import { createOwnerWithVehicle } from './helpers/test-data';
import { ReportClaimService } from '../apps/notification-worker/src/reports/report-claim.service';
import { REPORT_STATUS, ReportCreatedEvent } from '@app/contracts';

describe('ReportClaimService', () => {
	let prisma: PrismaClient;
	let claimService: ReportClaimService;

	beforeAll(() => {
		prisma = createTestPrismaClient();
		claimService = new ReportClaimService(prisma as never);
	});

	beforeEach(async () => {
		await cleanDatabase(prisma);
	});

	afterAll(async () => {
		await prisma.$disconnect();
	});

	it('allows only one concurrent worker to claim the same report', async () => {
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
			issueTypeCode: 1,
			createdAt: new Date().toISOString(),
		};

		const results = await Promise.all([
			claimService.claimReportForProcessing(event),
			claimService.claimReportForProcessing(event),
			claimService.claimReportForProcessing(event),
			claimService.claimReportForProcessing(event),
			claimService.claimReportForProcessing(event),
		]);

		const claimedCount = results.filter(Boolean).length;

		expect(claimedCount).toBe(1);

		const updatedReport = await prisma.report.findUniqueOrThrow({
			where: {
				id: report.id,
			},
		});

		expect(updatedReport.statusCode).toBe(REPORT_STATUS.PROCESSING);
	});
});
