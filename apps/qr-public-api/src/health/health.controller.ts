import { PrismaService } from '@app/database';
import { Controller, Get } from '@nestjs/common';

@Controller('health')
export class HealthController {
	constructor(private readonly prisma: PrismaService) {}

	@Get('live')
	live() {
		return { status: 'ok', service: 'qr-public-api' };
	}

	@Get('ready')
	async ready() {
		await this.prisma.$queryRaw`SELECT 1`;

		return {
			status: 'ok',
			service: 'qr-public-api',
			database: 'ok',
		};
	}
}
