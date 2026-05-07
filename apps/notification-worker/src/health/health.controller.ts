import { Controller, Get } from '@nestjs/common';
import { PrismaService } from '@app/database';

@Controller('health')
export class HealthController {
	constructor(private readonly prisma: PrismaService) {}

	@Get('live')
	live() {
		return {
			status: 'ok',
			service: 'notification-worker',
		};
	}

	@Get('ready')
	async ready() {
		await this.prisma.$queryRaw`SELECT 1`;

		return {
			status: 'ok',
			service: 'notification-worker',
			database: 'ok',
		};
	}
}
