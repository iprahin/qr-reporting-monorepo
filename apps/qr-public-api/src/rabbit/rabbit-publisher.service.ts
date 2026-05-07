import {
	RABBIT_EXCHANGE,
	RABBIT_QUEUE,
	RABBIT_ROUTING_KEY,
} from '@app/contracts';
import {
	Injectable,
	InternalServerErrorException,
	Logger,
	OnModuleDestroy,
	OnModuleInit,
} from '@nestjs/common';
import * as amqp from 'amqplib';

@Injectable()
export class RabbitPublisherService implements OnModuleInit, OnModuleDestroy {
	private readonly logger = new Logger(RabbitPublisherService.name);

	private connection: amqp.ChannelModel | null = null;
	private channel: amqp.ConfirmChannel | null = null;

	async onModuleInit(): Promise<void> {
		await this.connect();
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

		//позволяет дождаться подтверждения сообщения от RabbitMQ
		this.channel = await this.connection.createConfirmChannel();

		//создаём exchange rental.events
		await this.channel.assertExchange(RABBIT_EXCHANGE, 'topic', {
			durable: true,
		});

		//создаём очередь report.notifications, если её ещё нет
		await this.channel.assertQueue(RABBIT_QUEUE, {
			durable: true,
		});

		//если в rental.events пришло сообщение с ключом report.created, положить его в report.notifications
		await this.channel.bindQueue(
			RABBIT_QUEUE,
			RABBIT_EXCHANGE,
			RABBIT_ROUTING_KEY,
		);

		this.logger.log('RabbitMQ publisher is ready');
	}

	async publishReportCreated(event: unknown, eventId: string): Promise<void> {
		if (!this.channel) {
			throw new InternalServerErrorException('RabbitMQ channel is not ready');
		}

		const payload = Buffer.from(JSON.stringify(event));

		this.channel.publish(RABBIT_EXCHANGE, RABBIT_ROUTING_KEY, payload, {
			contentType: 'application/json',
			persistent: true,
			messageId: eventId,
			timestamp: Date.now(),
		});

		//ожидание подтверждения сообщения от RabbitMQ
		await this.channel.waitForConfirms();

		this.logger.log(`Event published: ${eventId}`);
	}
}
