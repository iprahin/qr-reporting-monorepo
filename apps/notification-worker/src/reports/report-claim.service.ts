import { REPORT_STATUS, ReportCreatedEvent } from '@app/contracts';
import { PrismaService } from '@app/database';
import { Injectable } from '@nestjs/common';

export type ReportForNotification = {
	id: string;
	vehicleId: string;
	ownerId: string;
	issueTypeCode: number;
	message: string | null;
	createdAt: Date;
	vehicle: {
		title: string;
		plateNumber: string | null;
		typeCode: number;
	};
	owner: {
		fullName: string;
		phone: string | null;
		telegramChatId: string | null;
	};
};

@Injectable()
export class ReportClaimService {
	constructor(private readonly prisma: PrismaService) {}

	async claimReportForProcessing(
		event: ReportCreatedEvent,
	): Promise<ReportForNotification | null> {
		return this.prisma.$transaction(async (tx) => {
			const alreadyProcessed = await tx.processedEvent.findUnique({
				where: {
					id: event.eventId,
				},
			});

			if (alreadyProcessed) {
				return null;
			}

			const claimResult = await tx.report.updateMany({
				where: {
					id: event.reportId,
					statusCode: REPORT_STATUS.PENDING,
				},
				data: {
					statusCode: REPORT_STATUS.PROCESSING,
				},
			});

			if (claimResult.count === 0) {
				return null;
			}

			const report = await tx.report.findUnique({
				where: {
					id: event.reportId,
				},
				select: {
					id: true,
					vehicleId: true,
					ownerId: true,
					issueTypeCode: true,
					message: true,
					createdAt: true,
					vehicle: {
						select: {
							title: true,
							plateNumber: true,
							typeCode: true,
						},
					},
					owner: {
						select: {
							fullName: true,
							phone: true,
							telegramChatId: true,
						},
					},
				},
			});

			if (!report) {
				throw new Error('Report not found');
			}

			return report;
		});
	}
}
