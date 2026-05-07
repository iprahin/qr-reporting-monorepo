import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { ALLOWED_ISSUE_TYPE_CODES } from '@app/contracts';

export class CreateReportDTO {
	@ApiProperty({
		description: 'Numeric issue type code',
		example: 1,
		enum: ALLOWED_ISSUE_TYPE_CODES,
		enumName: 'IssueTypeCode',
	})
	issueTypeCode?: unknown;

	@ApiPropertyOptional({
		description: 'Optional user message. Maximum length: 1000 characters.',
		example: 'Vehicle blocks the exit',
		maxLength: 1000,
	})
	message?: unknown;
}
