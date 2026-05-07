import {
	Injectable,
	Logger,
	OnModuleDestroy,
	OnModuleInit,
} from '@nestjs/common';
import * as amqp from 'amqplib';
import {
	MAX_RETRY_ATTEMPTS,
	RABBIT_DEAD_QUEUE,
	RABBIT_DEAD_ROUTING_KEY,
	RABBIT_DLX_EXCHANGE,
	RABBIT_EXCHANGE,
	RABBIT_QUEUE,
	RABBIT_RETRY_EXCHANGE,
	RABBIT_RETRY_QUEUE,
	RABBIT_RETRY_ROUTING_KEY,
	RABBIT_ROUTING_KEY,
	RETRY_DELAY_MS,
	OUTBOX_STATUS,
} from '@app/contracts';
import { PrismaService } from '@app/database';
import { context, SpanKind, trace } from '@opentelemetry/api';
import {
	extractTraceContext,
	injectCurrentTraceContext,
} from '@observability/trace-context';

const tracer = trace.getTracer('qr-public-api.outbox');

const PUBLISH_INTERVAL_MS = 2000;
const PUBLISH_BATCH_SIZE = 10;

@Injectable()
export class OutboxPublisherService implements OnModuleInit, OnModuleDestroy {
	private readonly logger = new Logger(OutboxPublisherService.name);

	private connection: amqp.ChannelModel | null = null;
	private channel: amqp.ConfirmChannel | null = null;
	private timer: NodeJS.Timeout | null = null;
	private isPublishing = false;

	constructor(private readonly prisma: PrismaService) {}

	async onModuleInit(): Promise<void> {
		await this.tryConnect();

		this.timer = setInterval(() => {
			void this.publishPendingEvents();
		}, PUBLISH_INTERVAL_MS);

		this.logger.log('Outbox publisher started');
	}

	async onModuleDestroy(): Promise<void> {
		if (this.timer) {
			clearInterval(this.timer);
		}

		await this.closeConnection();
	}

	private async tryConnect(): Promise<boolean> {
		if (this.channel) {
			return true;
		}

		const rabbitUrl = process.env.RABBITMQ_URL;

		if (!rabbitUrl) {
			this.logger.warn('RABBITMQ_URL is not defined');
			return false;
		}

		try {
			this.connection = await amqp.connect(rabbitUrl);
			this.channel = await this.connection.createConfirmChannel();

			await this.channel.assertExchange(RABBIT_EXCHANGE, 'topic', {
				durable: true,
			});

			await this.channel.assertExchange(RABBIT_RETRY_EXCHANGE, 'topic', {
				durable: true,
			});

			await this.channel.assertExchange(RABBIT_DLX_EXCHANGE, 'topic', {
				durable: true,
			});

			await this.channel.assertQueue(RABBIT_QUEUE, {
				durable: true,
			});

			await this.channel.assertQueue(RABBIT_RETRY_QUEUE, {
				durable: true,
				arguments: {
					'x-message-ttl': RETRY_DELAY_MS,
					'x-dead-letter-exchange': RABBIT_EXCHANGE,
					'x-dead-letter-routing-key': RABBIT_ROUTING_KEY,
				},
			});

			await this.channel.assertQueue(RABBIT_DEAD_QUEUE, {
				durable: true,
			});

			await this.channel.bindQueue(
				RABBIT_QUEUE,
				RABBIT_EXCHANGE,
				RABBIT_ROUTING_KEY,
			);

			await this.channel.bindQueue(
				RABBIT_RETRY_QUEUE,
				RABBIT_RETRY_EXCHANGE,
				RABBIT_RETRY_ROUTING_KEY,
			);

			await this.channel.bindQueue(
				RABBIT_DEAD_QUEUE,
				RABBIT_DLX_EXCHANGE,
				RABBIT_DEAD_ROUTING_KEY,
			);

			this.logger.log('RabbitMQ outbox publisher is ready');

			return true;
		} catch (error) {
			const errorMessage =
				error instanceof Error ? error.message : 'Unknown error';

			this.logger.warn(`RabbitMQ connection failed: ${errorMessage}`);

			await this.closeConnection();

			return false;
		}
	}

	private async closeConnection(): Promise<void> {
		try {
			await this.channel?.close();
		} catch {
			// ignore close error
		}

		try {
			await this.connection?.close();
		} catch {
			// ignore close error
		}

		this.channel = null;
		this.connection = null;
	}

	private async publishPendingEvents(): Promise<void> {
		if (this.isPublishing) {
			return;
		}

		this.isPublishing = true;

		try {
			const isConnected = await this.tryConnect();

			if (!isConnected || !this.channel) {
				return;
			}

			const events = await this.prisma.outboxEvent.findMany({
				where: {
					statusCode: OUTBOX_STATUS.PENDING,
				},
				orderBy: {
					createdAt: 'asc',
				},
				take: PUBLISH_BATCH_SIZE,
			});

			for (const event of events) {
				await this.publishOneEvent(event.id);
			}
		} finally {
			this.isPublishing = false;
		}
	}

	private async publishOneEvent(outboxEventId: string): Promise<void> {
		const event = await this.prisma.outboxEvent.findUnique({
			where: {
				id: outboxEventId,
			},
		});

		if (!event || event.statusCode !== OUTBOX_STATUS.PENDING) {
			return;
		}

		const parentContext =
			typeof event.traceContext === 'object' && event.traceContext !== null
				? extractTraceContext(event.traceContext as Record<string, unknown>)
				: undefined;

		const ctx = parentContext ?? context.active();

		await tracer.startActiveSpan(
			'outbox.publish_one',
			{
				kind: SpanKind.CONSUMER,
			},
			ctx,
			async (span) => {
				try {
					span.setAttribute('outbox.event_id', event.id);
					span.setAttribute('rabbitmq.routing_key', event.routingKey);

					if (!this.channel) {
						return;
					}

					const rabbitHeaders = injectCurrentTraceContext();

					const payload = Buffer.from(JSON.stringify(event.payload));

					this.channel.publish(RABBIT_EXCHANGE, event.routingKey, payload, {
						contentType: 'application/json',
						persistent: true,
						messageId: event.id,
						timestamp: Date.now(),
						headers: rabbitHeaders,
					});

					await this.channel.waitForConfirms();

					await this.prisma.outboxEvent.update({
						where: {
							id: event.id,
						},
						data: {
							statusCode: OUTBOX_STATUS.PUBLISHED,
							publishedAt: new Date(),
							lastError: null,
						},
					});

					span.setAttribute('outbox.status', 'published');

					this.logger.log(`Outbox event published: ${event.id}`);
				} catch (error) {
					span.recordException(error as Error);

					const errorMessage =
						error instanceof Error ? error.message : 'Unknown error';

					const nextAttemptCount = event.attemptCount + 1;

					await this.prisma.outboxEvent.update({
						where: {
							id: event.id,
						},
						data: {
							attemptCount: nextAttemptCount,
							lastError: errorMessage.slice(0, 1000),
							statusCode:
								nextAttemptCount >= MAX_RETRY_ATTEMPTS
									? OUTBOX_STATUS.FAILED
									: OUTBOX_STATUS.PENDING,
						},
					});

					this.logger.error(`Outbox publish failed: ${event.id}`);

					await this.closeConnection();

					throw error;
				} finally {
					span.end();
				}
			},
		);
	}
}
