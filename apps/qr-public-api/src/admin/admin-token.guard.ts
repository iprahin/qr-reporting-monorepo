import {
	CanActivate,
	ExecutionContext,
	Injectable,
	UnauthorizedException,
} from '@nestjs/common';
import { timingSafeEqual } from 'crypto';

type RequestWithHeaders = {
	headers: Record<string, string | string[] | undefined>;
};

@Injectable()
export class AdminTokenGuard implements CanActivate {
	canActivate(context: ExecutionContext): boolean {
		const expectedToken = process.env.ADMIN_TOKEN;

		if (!expectedToken) {
			throw new UnauthorizedException('Admin token is not configured');
		}

		const request = context.switchToHttp().getRequest<RequestWithHeaders>();
		const rawToken = request.headers['x-admin-token'];

		const actualToken = Array.isArray(rawToken) ? rawToken[0] : rawToken;

		if (!actualToken) {
			throw new UnauthorizedException('Admin token is required');
		}

		if (!this.safeEqual(actualToken, expectedToken)) {
			throw new UnauthorizedException('Invalid admin token');
		}

		return true;
	}

	private safeEqual(actual: string, expected: string): boolean {
		const actualBuffer = Buffer.from(actual);
		const expectedBuffer = Buffer.from(expected);

		if (actualBuffer.length !== expectedBuffer.length) {
			return false;
		}

		return timingSafeEqual(actualBuffer, expectedBuffer);
	}
}
