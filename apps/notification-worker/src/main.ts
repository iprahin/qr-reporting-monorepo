import 'dotenv/config';
import { startTelemetry, shutdownTelemetry } from '@observability/telemetry';

startTelemetry('notification-worker');

import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';

async function bootstrap() {
	const app = await NestFactory.create(AppModule);

	const port = Number(process.env.WORKER_HEALTH_PORT ?? 3001);

	process.on('SIGTERM', () => {
		void shutdownTelemetry();
	});

	process.on('SIGINT', () => {
		void shutdownTelemetry();
	});

	await app.listen(port);
}

void bootstrap();
