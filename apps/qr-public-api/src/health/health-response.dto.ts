import { ApiProperty } from '@nestjs/swagger';

export class LiveHealthResponseDto {
	@ApiProperty({ example: 'ok' })
	status!: string;

	@ApiProperty({ example: 'qr-public-api' })
	service!: string;
}

export class ReadyHealthResponseDto {
	@ApiProperty({ example: 'ok' })
	status!: string;

	@ApiProperty({ example: 'qr-public-api' })
	service!: string;

	@ApiProperty({ example: 'ok' })
	database!: string;
}
