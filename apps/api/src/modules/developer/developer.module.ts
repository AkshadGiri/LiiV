import { Module } from '@nestjs/common';
import { ApiKeyService } from './api-key.service';
import { ApiUsageService } from './api-usage.service';
import { DeveloperController } from './developer.controller';

@Module({
  controllers: [DeveloperController],
  providers: [ApiKeyService, ApiUsageService],
  exports: [ApiKeyService, ApiUsageService],
})
export class DeveloperModule {}
