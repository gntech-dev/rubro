import { Module } from '@nestjs/common';
import { IdentityController } from './identity.controller';
import { RbacGuard } from './rbac.guard';

@Module({
  controllers: [IdentityController],
  providers: [RbacGuard],
  exports: [RbacGuard],
})
export class IdentityModule {}
