import { Controller, Get } from '@nestjs/common';
import { ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import {
	LiveHealthResponseDto,
	ReadyHealthResponseDto,
} from './health-response.dto';
import { PrismaService } from '@app/database';

@ApiTags('health')
@Controller('health')
export class HealthController {
	constructor(private readonly prisma: PrismaService) {}

	@Get('live')
	@ApiOperation({
		summary: 'Liveness probe',
	})
	@ApiOkResponse({
		type: LiveHealthResponseDto,
	})
	live() {
		return {
			status: 'ok',
			service: 'qr-public-api',
		};
	}

	@Get('ready')
	@ApiOperation({
		summary: 'Readiness probe',
		description: 'Checks that API can reach PostgreSQL.',
	})
	@ApiOkResponse({
		type: ReadyHealthResponseDto,
	})
	async ready() {
		await this.prisma.$queryRaw`SELECT 1`;

		return {
			status: 'ok',
			service: 'qr-public-api',
			database: 'ok',
		};
	}
}
