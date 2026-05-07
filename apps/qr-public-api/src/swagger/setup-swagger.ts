import { INestApplication } from '@nestjs/common';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';

export function setupSwagger(app: INestApplication): void {
	if (process.env.SWAGGER_ENABLED !== 'true') {
		return;
	}

	const swaggerPath = process.env.SWAGGER_PATH ?? 'docs';

	const config = new DocumentBuilder()
		.setTitle('QR Reporting API')
		.setDescription(
			[
				'Public QR reporting API for vehicle issues.',
				'',
				'Important:',
				'- public report creation requires Idempotency-Key header',
				'- admin endpoints require X-Admin-Token header',
				'- status/type fields are numeric codes, not database enums',
			].join('\n'),
		)
		.setVersion('1.0.0')
		.addTag('public-reports', 'Public QR report creation')
		.addTag('admin-reports', 'Admin report operations')
		.addTag('health', 'Service healthchecks')
		.addApiKey(
			{
				type: 'apiKey',
				name: 'X-Admin-Token',
				in: 'header',
				description: 'Admin token for protected admin endpoints',
			},
			'admin-token',
		)
		.build();

	const documentFactory = () => SwaggerModule.createDocument(app, config);

	SwaggerModule.setup(swaggerPath, app, documentFactory, {
		jsonDocumentUrl: `${swaggerPath}/json`,
	});
}
