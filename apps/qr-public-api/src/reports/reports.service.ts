import {
	BadRequestException,
	Injectable,
	InternalServerErrorException,
	NotFoundException,
} from '@nestjs/common';
import { createUuidV7, isUuidV7 } from '../common/uuid-v7';
import { CreateReportDTO } from './create-report.dto';
import { RabbitPublisherService } from '../rabbit/rabbit-publisher.service';
import {
	ALLOWED_ISSUE_TYPE_CODES,
	EVENT_TYPE,
	ISSUE_TYPE,
	OUTBOX_STATUS,
	PUBLIC_REPORT_REQUEST_STATUS,
	REPORT_STATUS,
} from '@app/contracts';
import { ReportCreatedEvent } from '@app/contracts';
import { RABBIT_ROUTING_KEY } from '@app/contracts';
import { PrismaService } from '@app/database';
import { ConflictException } from '@nestjs/common';
import { hmacSha256, sha256, stableJson } from '../common/hash';
import { trace } from '@opentelemetry/api';
import { injectCurrentTraceContext } from '@observability/trace-context';

const tracer = trace.getTracer('qr-public-api.reports');

type CreateReportResult = {
	success: boolean;
	message: string;
	report: {
		id: string;
		ownerId: string;
		createdAt: Date | string;
		vehicleId: string;
		statusCode: number;
		issueTypeCode: number;
	};
	eventId: string;
};

function isCreateReportResult(value: unknown): value is CreateReportResult {
	if (!value || typeof value !== 'object') {
		return false;
	}

	const candidate = value as Partial<CreateReportResult>;

	return (
		candidate.success === true &&
		typeof candidate.message === 'string' &&
		typeof candidate.eventId === 'string' &&
		!!candidate.report &&
		typeof candidate.report === 'object' &&
		typeof candidate.report.id === 'string'
	);
}

@Injectable()
export class ReportsService {
	constructor(
		private readonly prisma: PrismaService,
		private readonly rabbitPublisher: RabbitPublisherService,
	) {}

	async createReport(
		vehicleId: string,
		body: CreateReportDTO,
		rawIdempotencyKey: string | undefined,
	) {
		if (!isUuidV7(vehicleId)) {
			throw new BadRequestException('Invalid vehicle id');
		}

		const issueTypeCode = Number(body.issueTypeCode);

		if (
			!Number.isInteger(issueTypeCode) ||
			!ALLOWED_ISSUE_TYPE_CODES.includes(issueTypeCode)
		) {
			throw new BadRequestException('Invalid issue type code');
		}

		if (
			issueTypeCode === ISSUE_TYPE.OTHER &&
			(body.message === undefined || typeof body.message !== 'string')
		) {
			throw new BadRequestException('Invalid message');
		}

		const message =
			typeof body.message === 'string' && body.message.trim().length > 0
				? body.message.trim()
				: null;

		if (message && message.length > 1000) {
			throw new BadRequestException('Message is too long');
		}

		const idempotencyKey = this.normalizeIdempotencyKey(rawIdempotencyKey);

		const idempotencySecret = process.env.IDEMPOTENCY_SECRET;

		if (!idempotencySecret) {
			throw new Error('IDEMPOTENCY_SECRET is not defined');
		}

		const keyHash = hmacSha256(idempotencyKey, idempotencySecret);

		const normalizedPayload = {
			vehicleId,
			issueTypeCode,
			message,
		};

		const payloadHash = sha256(stableJson(normalizedPayload));

		const vehicle = await this.prisma.vehicle.findFirst({
			where: {
				id: vehicleId,
				isActive: true,
			},
			select: {
				id: true,
				ownerId: true,
			},
		});

		if (!vehicle) {
			throw new NotFoundException('Vehicle not found');
		}

		return tracer.startActiveSpan('public_report.create', async (span) => {
			try {
				span.setAttribute('vehicle.id', vehicleId);

				const result = await this.prisma.$transaction<CreateReportResult>(
					async (tx) => {
						await tx.$executeRaw`
						SELECT pg_advisory_xact_lock(
							hashtext(${vehicleId}),
							hashtext(${keyHash})
						)
						`;

						const existingRequest = await tx.publicReportRequest.findUnique({
							where: {
								vehicleId_keyHash: {
									vehicleId,
									keyHash,
								},
							},
							select: {
								payloadHash: true,
								responseBody: true,
								statusCode: true,
							},
						});

						if (existingRequest) {
							if (existingRequest.payloadHash !== payloadHash) {
								throw new ConflictException('Idempotency-Key payload mismatch');
							}

							if (existingRequest.responseBody) {
								if (!isCreateReportResult(existingRequest.responseBody)) {
									throw new InternalServerErrorException(
										'Stored idempotency response is corrupted',
									);
								}

								return existingRequest.responseBody;
							}

							throw new ConflictException('Request is still processing');
						}

						await this.checkVehicleSpamGuard(tx, vehicleId);

						const requestId = createUuidV7();
						const reportId = createUuidV7();
						const eventId = createUuidV7();

						await tx.publicReportRequest.create({
							data: {
								id: requestId,
								vehicleId,
								keyHash,
								payloadHash,
								statusCode: PUBLIC_REPORT_REQUEST_STATUS.PROCESSING,
								expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
							},
						});

						const report = await tx.report.create({
							data: {
								id: reportId,
								vehicleId: vehicle.id,
								ownerId: vehicle.ownerId,
								issueTypeCode,
								statusCode: REPORT_STATUS.PENDING,
								message,
							},
							select: {
								id: true,
								vehicleId: true,
								ownerId: true,
								issueTypeCode: true,
								statusCode: true,
								createdAt: true,
							},
						});

						const event: ReportCreatedEvent = {
							eventId,
							reportId: report.id,
							vehicleId: report.vehicleId,
							ownerId: report.ownerId,
							issueTypeCode: report.issueTypeCode,
							createdAt: report.createdAt.toISOString(),
						};

						const traceContext = injectCurrentTraceContext();

						await tx.outboxEvent.create({
							data: {
								id: eventId,
								reportId: report.id,
								typeCode: EVENT_TYPE.REPORT_CREATED,
								routingKey: RABBIT_ROUTING_KEY,
								payload: event,
								traceContext,
								statusCode: OUTBOX_STATUS.PENDING,
							},
						});

						const responseBody: CreateReportResult = {
							success: true,
							message: 'Report accepted',
							report,
							eventId,
						};

						await tx.publicReportRequest.update({
							where: {
								id: requestId,
							},
							data: {
								reportId: report.id,
								responseBody,
								statusCode: PUBLIC_REPORT_REQUEST_STATUS.COMPLETED,
							},
						});

						return responseBody;
					},
				);

				span.setAttribute('report.id', result.report.id);
				span.setAttribute('event.id', result.eventId);

				return result;
			} catch (error) {
				span.recordException(error as Error);
				throw error;
			} finally {
				span.end();
			}
		});
	}

	private async checkVehicleSpamGuard(
		tx: Pick<PrismaService, 'report'>,
		vehicleId: string,
	): Promise<void> {
		const windowStart = new Date(Date.now() - 10 * 60 * 1000);

		const recentReportsCount = await tx.report.count({
			where: {
				vehicleId,
				createdAt: {
					gte: windowStart,
				},
				statusCode: {
					in: [
						REPORT_STATUS.PENDING,
						REPORT_STATUS.PROCESSING,
						REPORT_STATUS.SENT,
					],
				},
			},
		});

		if (recentReportsCount >= 3) {
			throw new ConflictException('Too many reports for this vehicle');
		}
	}

	private normalizeIdempotencyKey(value: string | undefined): string {
		if (!value || value.trim().length === 0) {
			throw new BadRequestException('Idempotency-Key header is required');
		}

		const normalized = value.trim();

		if (normalized.length < 16 || normalized.length > 128) {
			throw new BadRequestException('Invalid Idempotency-Key header');
		}

		return normalized;
	}
}
