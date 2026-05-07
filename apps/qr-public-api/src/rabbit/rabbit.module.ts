import { Module } from '@nestjs/common';
import { OutboxPublisherService } from './outbox-publisher.service';
import { DatabaseModule } from '@app/database';

@Module({
	imports: [DatabaseModule],
	providers: [OutboxPublisherService],
})
export class RabbitModule {}
