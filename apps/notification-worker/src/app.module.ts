import { Module } from '@nestjs/common';
import { RabbitModule } from './rabbit/rabbit.module';
import { RecoveryModule } from './recovery/recovery.module';
import { HealthModule } from './health/health.module';

@Module({
	imports: [RabbitModule, RecoveryModule, HealthModule],
})
export class AppModule {}
