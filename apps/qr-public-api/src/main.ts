import 'dotenv/config';
import { startTelemetry, shutdownTelemetry } from '@observability/telemetry';

startTelemetry('qr-public-api');

import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';
import { setupSwagger } from './swagger/setup-swagger';

async function bootstrap() {
	const app = await NestFactory.create(AppModule);

	setupSwagger(app);

	const port = Number(process.env.PORT ?? 3000);

	process.on('SIGTERM', () => {
		void shutdownTelemetry();
	});

	process.on('SIGINT', () => {
		void shutdownTelemetry();
	});

	await app.listen(port);
}

void bootstrap();
