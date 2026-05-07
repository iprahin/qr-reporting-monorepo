import { createHash, createHmac } from 'crypto';

export function sha256(value: string): string {
	return createHash('sha256').update(value).digest('hex');
}

export function hmacSha256(value: string, secret: string): string {
	return createHmac('sha256', secret).update(value).digest('hex');
}

export function stableJson(value: unknown): string {
	return JSON.stringify(
		value,
		Object.keys(value as Record<string, unknown>).sort(),
	);
}
