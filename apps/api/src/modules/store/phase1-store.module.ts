import { Global, Module } from '@nestjs/common';
import { Phase1StoreService } from './phase1-store.service';
import { Phase2StoreService } from './phase2-store.service';

@Global()
@Module({
  providers: [Phase1StoreService, Phase2StoreService],
  exports: [Phase1StoreService, Phase2StoreService],
})
export class Phase1StoreModule {}
