import { Global, Module } from '@nestjs/common';
import { JOB_BACKOFF_MS, JobsService } from './jobs.service';

@Global()
@Module({
  providers: [JobsService, { provide: JOB_BACKOFF_MS, useValue: 10_000 }],
  exports: [JobsService, JOB_BACKOFF_MS],
})
export class JobsModule {}
