import { ApiProperty } from '@nestjs/swagger';

export class ReportDto {
	@ApiProperty({
		example: '0196a3f5-7f3a-7f87-8d4b-9fdc2c15a001',
	})
	id!: string;

	@ApiProperty({
		example: '0196a3f4-f2f2-7d92-a2a5-9d5c9f7d4001',
	})
	vehicleId!: string;

	@ApiProperty({
		example: '0196a3f4-ea61-7fd4-a91c-8f612aa2f001',
	})
	ownerId!: string;

	@ApiProperty({
		example: 1,
		description: 'Numeric issue type code',
	})
	issueTypeCode!: number;

	@ApiProperty({
		example: 1,
		description: 'Numeric report status code',
	})
	statusCode!: number;

	@ApiProperty({
		example: '2026-05-07T10:00:00.000Z',
	})
	createdAt!: string;
}

export class CreateReportResponseDto {
	@ApiProperty({ example: true })
	success!: boolean;

	@ApiProperty({ example: 'Report accepted' })
	message!: string;

	@ApiProperty({ type: ReportDto })
	report!: ReportDto;

	@ApiProperty({
		example: '0196a3f5-86c7-7ee9-9f89-9d77a9f74001',
	})
	eventId!: string;
}
