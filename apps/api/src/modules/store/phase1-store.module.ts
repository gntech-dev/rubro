import { Global, Module } from '@nestjs/common';
import { Phase1StoreService } from './phase1-store.service';
import { Phase2StoreService } from './phase2-store.service';
import { Phase3StoreService } from './phase3-store.service';
import { Phase4StoreService } from './phase4-store.service';
import { Phase5StoreService } from './phase5-store.service';

@Global()
@Module({
  providers: [
    Phase1StoreService,
    Phase2StoreService,
    Phase3StoreService,
    Phase4StoreService,
    Phase5StoreService,
  ],
  exports: [
    Phase1StoreService,
    Phase2StoreService,
    Phase3StoreService,
    Phase4StoreService,
    Phase5StoreService,
  ],
})
export class Phase1StoreModule {}
