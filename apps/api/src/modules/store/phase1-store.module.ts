import { Global, Module } from '@nestjs/common';
import { Phase1StoreService } from './phase1-store.service';

@Global()
@Module({
  providers: [Phase1StoreService],
  exports: [Phase1StoreService],
})
export class Phase1StoreModule {}
