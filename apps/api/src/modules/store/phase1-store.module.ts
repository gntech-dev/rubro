import { Global, Module } from '@nestjs/common';
import { Phase1StoreService } from './phase1-store.service';
import { Phase2StoreService } from './phase2-store.service';
import { Phase3StoreService } from './phase3-store.service';

@Global()
@Module({
  providers: [Phase1StoreService, Phase2StoreService, Phase3StoreService],
  exports: [Phase1StoreService, Phase2StoreService, Phase3StoreService],
})
export class Phase1StoreModule {}
