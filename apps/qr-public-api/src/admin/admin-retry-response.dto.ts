import { ApiProperty } from '@nestjs/swagger';

export class AdminRetryResponseDto {
	@ApiProperty({ example: true })
	success!: boolean;

	@ApiProperty({ example: 'Manual retry created' })
	message!: string;

	@ApiProperty({
		example: '0196a3f5-7f3a-7f87-8d4b-9fdc2c15a001',
	})
	reportId!: string;

	@ApiProperty({
		example: '0196a3f5-86c7-7ee9-9f89-9d77a9f74001',
	})
	eventId!: string;
}
