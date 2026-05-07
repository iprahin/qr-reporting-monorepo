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
	NOTIFICATION_CHANNEL,
	ReportCreatedEvent,
	NOTIFICATION_LOG_STATUS,
} from '@app/contracts';
import { context, SpanKind, trace } from '@opentelemetry/api';
import {
	extractTraceContext,
	injectCurrentTraceContext,
} from '@observability/trace-context';
import { NotificationProcessorService } from '../notifications/notification-processor.service';
import { ReportFailureService } from '../reports/report-failure.service';
import { NotificationLogService } from '@notification-logs/notification-log.service';

const tracer = trace.getTracer('notification-worker.reports');

@Injectable()
export class ReportConsumerService implements OnModuleInit, OnModuleDestroy {
	private readonly logger = new Logger(ReportConsumerService.name);

	private connection: amqp.ChannelModel | null = null;
	private channel: amqp.ConfirmChannel | null = null;

	constructor(
		private readonly reportFailureService: ReportFailureService,
		private readonly notificationProcessor: NotificationProcessorService,
		private readonly notificationLogs: NotificationLogService,
	) {}

	async onModuleInit(): Promise<void> {
		await this.connect();
		await this.startConsuming();
	}

	async onModuleDestroy(): Promise<void> {
		await this.channel?.close();
		await this.connection?.close();
	}

	private async connect(): Promise<void> {
		const rabbitUrl = process.env.RABBITMQ_URL;

		if (!rabbitUrl) {
			throw new Error('RABBITMQ_URL is not defined');
		}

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

		await this.channel.prefetch(5);
		await this.channel.prefetch(5);

		this.logger.log('RabbitMQ consumer is ready');
	}

	private getRetryAttempt(message: amqp.ConsumeMessage): number {
		return this.parseRetryAttempt(
			message.properties.headers?.['x-retry-attempt'],
		);
	}

	private parseRetryAttempt(rawAttempt: unknown): number {
		if (typeof rawAttempt === 'number') {
			return rawAttempt;
		}

		if (typeof rawAttempt === 'string') {
			const parsedAttempt = Number(rawAttempt);

			return Number.isInteger(parsedAttempt) ? parsedAttempt : 0;
		}

		return 0;
	}

	private async publishToRetry(
		message: amqp.ConsumeMessage,
		event: ReportCreatedEvent,
		errorMessage: string,
	): Promise<void> {
		if (!this.channel) {
			throw new Error('RabbitMQ channel is not ready');
		}

		const currentAttempt = this.getRetryAttempt(message);
		const nextAttempt = currentAttempt + 1;
		const traceHeaders = injectCurrentTraceContext();

		const headers = {
			...message.properties.headers,
			...traceHeaders,
			'x-retry-attempt': nextAttempt,
			'x-last-error': errorMessage.slice(0, 500),
		};

		this.channel.publish(
			RABBIT_RETRY_EXCHANGE,
			RABBIT_RETRY_ROUTING_KEY,
			Buffer.from(JSON.stringify(event)),
			{
				contentType: 'application/json',
				persistent: true,
				messageId: event.eventId,
				timestamp: Date.now(),
				headers,
			},
		);

		await this.channel.waitForConfirms();

		await this.notificationLogs.create({
			deliveryId: null,
			eventId: event.eventId,
			reportId: event.reportId,
			channelCode: NOTIFICATION_CHANNEL.TELEGRAM,
			statusCode: NOTIFICATION_LOG_STATUS.RETRY_SCHEDULED,
			message: 'Message scheduled for retry',
			metadata: {
				nextAttempt,
				errorMessage,
			},
		});

		this.logger.warn(
			`Message scheduled for retry: ${event.eventId}, attempt: ${nextAttempt}`,
		);
	}

	private async publishToDeadLetter(
		message: amqp.ConsumeMessage,
		event: ReportCreatedEvent,
		errorMessage: string,
	): Promise<void> {
		if (!this.channel) {
			throw new Error('RabbitMQ channel is not ready');
		}

		const retryAttempt = this.getRetryAttempt(message);

		const deadPayload = {
			...event,
			failedAt: new Date().toISOString(),
			retryAttempt,
			errorMessage,
		};

		const traceHeaders = injectCurrentTraceContext();

		const headers = {
			...message.properties.headers,
			...traceHeaders,
			'x-retry-attempt': retryAttempt,
			'x-final-error': errorMessage.slice(0, 500),
		};

		this.channel.publish(
			RABBIT_DLX_EXCHANGE,
			RABBIT_DEAD_ROUTING_KEY,
			Buffer.from(JSON.stringify(deadPayload)),
			{
				contentType: 'application/json',
				persistent: true,
				messageId: event.eventId,
				timestamp: Date.now(),
				headers,
			},
		);

		await this.channel.waitForConfirms();

		await this.notificationLogs.create({
			deliveryId: null,
			eventId: event.eventId,
			reportId: event.reportId,
			channelCode: NOTIFICATION_CHANNEL.TELEGRAM,
			statusCode: NOTIFICATION_LOG_STATUS.DEAD_LETTERED,
			message: 'Message sent to DLQ',
			metadata: {
				retryAttempt,
				errorMessage,
			},
		});

		this.logger.error(
			`Message sent to DLQ: ${event.eventId}, attempts: ${retryAttempt}`,
		);
	}

	private async startConsuming(): Promise<void> {
		if (!this.channel) {
			throw new Error('RabbitMQ channel is not ready');
		}

		await this.channel.consume(
			RABBIT_QUEUE,
			(message) => {
				if (!message) {
					return;
				}

				void this.handleMessage(message);
			},
			{
				noAck: false,
			},
		);

		this.logger.log(`Consuming queue: ${RABBIT_QUEUE}`);
	}

	private async handleMessage(message: amqp.ConsumeMessage): Promise<void> {
		if (!this.channel) {
			throw new Error('RabbitMQ channel is not ready');
		}

		//let event: ReportCreatedEvent | null = null;
		let parsedEvent: ReportCreatedEvent | null = null;

		try {
			const event = this.parseMessage(message);

			if (!event) {
				this.channel.ack(message);
				return;
			}

			parsedEvent = event;

			const parentContext = extractTraceContext(
				message.properties.headers ?? {},
			);

			const ctx = parentContext ?? context.active();

			this.logger.log(`Received event: ${event.eventId}`);
			this.logger.log(`Report ID: ${event.reportId}`);

			await tracer.startActiveSpan(
				'report_notification.process',
				{
					kind: SpanKind.CONSUMER,
				},
				ctx,
				async (span) => {
					try {
						span.setAttribute('event.id', event.eventId);
						span.setAttribute('report.id', event.reportId);
						span.setAttribute('vehicle.id', event.vehicleId);
						span.setAttribute('owner.id', event.ownerId);

						await this.notificationProcessor.process(event);

						span.setAttribute('message.status', 'processed');
					} catch (error) {
						span.recordException(error as Error);
						throw error;
					} finally {
						span.end();
					}
				},
			);

			this.channel.ack(message);

			this.logger.log(`Message acknowledged: ${event.eventId}`);
		} catch (error) {
			const errorMessage =
				error instanceof Error ? error.message : 'Unknown error';

			this.logger.error(`Message processing failed: ${errorMessage}`);

			if (!parsedEvent) {
				this.channel.ack(message);
				return;
			}

			const currentAttempt = this.getRetryAttempt(message);

			if (currentAttempt < MAX_RETRY_ATTEMPTS) {
				await this.reportFailureService.resetReportToPending(
					parsedEvent.reportId,
					errorMessage,
				);
				await this.publishToRetry(message, parsedEvent, errorMessage);
				this.channel.ack(message);
				return;
			}

			await this.reportFailureService.markReportAsFailed(
				parsedEvent.reportId,
				errorMessage,
			);
			await this.publishToDeadLetter(message, parsedEvent, errorMessage);
			this.channel.ack(message);
		}
	}

	private parseMessage(message: amqp.ConsumeMessage): ReportCreatedEvent {
		const rawPayload = message.content.toString('utf8');
		const parsed: unknown = JSON.parse(rawPayload);

		if (!this.isReportCreatedEvent(parsed)) {
			throw new Error('Invalid report.created event payload');
		}

		return parsed;
	}

	private isReportCreatedEvent(value: unknown): value is ReportCreatedEvent {
		if (typeof value !== 'object' || value === null) {
			return false;
		}

		const candidate = value as Record<string, unknown>;

		return (
			typeof candidate.eventId === 'string' &&
			typeof candidate.reportId === 'string' &&
			typeof candidate.vehicleId === 'string' &&
			typeof candidate.ownerId === 'string' &&
			typeof candidate.issueTypeCode === 'number' &&
			typeof candidate.createdAt === 'string'
		);
	}
}
