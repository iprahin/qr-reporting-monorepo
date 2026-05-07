import { Injectable } from '@nestjs/common';
import { Prisma } from '../../../generated/prisma/client';
import { v7 as uuidv7 } from 'uuid';
import { PrismaService } from '@app/database';

type NotificationLogClient = Pick<
	PrismaService | Prisma.TransactionClient,
	'notificationLog'
>;

export type CreateNotificationLogInput = {
	deliveryId?: string | null;
	eventId: string;
	reportId: string;
	channelCode: number;
	statusCode: number;
	message: string;
	metadata?: Prisma.InputJsonValue;
};

@Injectable()
export class NotificationLogService {
	constructor(private readonly prisma: PrismaService) {}

	async create(
		input: CreateNotificationLogInput,
		client: NotificationLogClient = this.prisma,
	): Promise<void> {
		await client.notificationLog.create({
			data: {
				id: uuidv7(),
				deliveryId: input.deliveryId ?? null,
				eventId: input.eventId,
				reportId: input.reportId,
				channelCode: input.channelCode,
				statusCode: input.statusCode,
				message: input.message,
				metadata: input.metadata ?? undefined,
			},
		});
	}
}
